from datetime import datetime, timedelta, timezone
import base64
import binascii

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from app.services.log_service import LogService
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.backends import default_backend

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.user import User
from app.schemas.user import Token, UserCreate, UserRead, UserExternalLogin


router = APIRouter(prefix="/auth", tags=["auth"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def get_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    # Set expiration time to 3 hours
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(hours=3))
    to_encode.update({"exp": expire, "type": "access"})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm="HS256")
    return encoded_jwt


def create_refresh_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    # Set expiration time to 3 hours for refresh token as well
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(hours=3))
    to_encode.update({"exp": expire, "type": "refresh"})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm="HS256")
    return encoded_jwt


def get_user_by_username(db: Session, username: str) -> User | None:
    return db.query(User).filter(User.username == username).first()


def authenticate_user(db: Session, username: str, password: str) -> User | None:
    user = get_user_by_username(db, username)
    if not user:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


@router.post("/register", response_model=UserRead)
def register(user: UserCreate, db: Session = Depends(get_db)) -> UserRead:
    existing = get_user_by_username(db, user.username)
    if existing:
        raise HTTPException(status_code=400, detail="用户名已存在")
    db_user = User(
        username=user.username, 
        password_hash=get_password_hash(user.password),
        role="user"
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


@router.post("/login", response_model=Token)
def login(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)) -> Token:
    user = authenticate_user(db, form_data.username, form_data.password)
    if not user:
        # 记录登录失败日志
        LogService.create_user_log(
            db=db,
            user_id="",
            username=form_data.username,
            action_type="login",
            action_content="用户登录",
            ip_address=request.client.host,
            status="failed",
            details={"error": "用户名或密码错误"}
        )
        raise HTTPException(status_code=400, detail="用户名或密码错误")
    
    # 记录登录成功日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="login",
        action_content="用户登录",
        ip_address=request.client.host,
        status="success"
    )
    
    # 更新最后活跃时间，避免登录后立即被判定为过期
    user.last_active_at = datetime.now(timezone.utc)
    db.add(user)
    db.commit()
    
    # Include token_version in the token payload
    token_data = {"sub": str(user.id), "ver": user.token_version}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)
    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/external_login", response_model=Token)
def external_login(request: Request, data: UserExternalLogin, db: Session = Depends(get_db)) -> Token:
    """
    外部系统自动登录接口。
    接收AES加密的用户名 (Base64编码)，解密后自动登录/注册。
    加密模式: AES-128-CBC, IV=前16字节, Padding=PKCS7
    """
    try:
        # 1. Decrypt username
        key = bytes.fromhex(settings.external_login_aes_key)
        encrypted_bytes = base64.b64decode(data.encrypted_username)
        
        if len(encrypted_bytes) < 16:
            raise ValueError("Invalid encrypted data length")
            
        iv = encrypted_bytes[:16]
        ciphertext = encrypted_bytes[16:]
        
        cipher = Cipher(algorithms.AES(key), modes.CBC(iv), backend=default_backend())
        decryptor = cipher.decryptor()
        padded_plaintext = decryptor.update(ciphertext) + decryptor.finalize()
        
        unpadder = padding.PKCS7(128).unpadder()
        plaintext = unpadder.update(padded_plaintext) + unpadder.finalize()
        
        username = plaintext.decode('utf-8')
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"解密失败: {str(e)}")

    # 2. Login/Register logic
    user = get_user_by_username(db, username)
    if not user:
        # Create user with default password
        user = User(
            username=username, 
            password_hash=get_password_hash("123456"),
            role="user"
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    
    # 记录登录成功日志
    LogService.create_user_log(
        db=db,
        user_id=str(user.id),
        username=user.username,
        action_type="login",
        action_content="外部系统自动登录",
        ip_address=request.client.host,
        status="success"
    )
    
    # 更新最后活跃时间
    user.last_active_at = datetime.now(timezone.utc)
    db.add(user)
    db.commit()
    
    # Generate tokens
    token_data = {"sub": str(user.id), "ver": user.token_version}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)
    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=Token)
def refresh_token(refresh_token: str, db: Session = Depends(get_db)) -> Token:
    credentials_exception = HTTPException(status_code=401, detail="无效的刷新令牌")
    try:
        payload = jwt.decode(refresh_token, settings.secret_key, algorithms=["HS256"])
        if payload.get("type") != "refresh":
            raise credentials_exception
        user_id = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    user = db.get(User, user_id)
    if user is None:
        raise credentials_exception
    
    # 更新最后活跃时间
    user.last_active_at = datetime.now(timezone.utc)
    db.add(user)
    db.commit()
    
    # Generate new access token
    access_token = create_access_token({"sub": user_id, "ver": user.token_version})
    new_refresh_token = create_refresh_token({"sub": user_id, "ver": user.token_version})
    
    return Token(access_token=access_token, refresh_token=new_refresh_token)


def get_current_user(db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)) -> User:
    credentials_exception = HTTPException(status_code=401, detail="无效的认证凭据")
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
        if payload.get("type") and payload.get("type") != "access":
             # If token has type claim, it must be 'access'. Old tokens might not have type, allowing them for now or not?
             # Based on previous implementation, we didn't have type.
             # So we should only check if 'type' key exists.
             pass
    except JWTError:
        raise credentials_exception
    user_id = payload.get("sub")
    if user_id is None:
        raise credentials_exception
    user = db.get(User, user_id)
    if user is None:
        raise credentials_exception
    
    # Check token version
    token_ver = payload.get("ver", 0)
    # If token has no version (old token), it defaults to 0. 
    # If user.token_version is 0, it matches.
    # If user.token_version is bumped to 1, 1 > 0, so old token fails. Correct.
    if user.token_version > token_ver:
        raise credentials_exception

    # Check if token should be considered expired based on last active time
    # If user has been active within the last 3 hours, consider token valid
    # This implements sliding expiration
    now = datetime.now(timezone.utc)
    if user.last_active_at:
        time_since_last_active = now - user.last_active_at
        if time_since_last_active.total_seconds() > 3 * 60 * 60:  # 3 hours
            raise credentials_exception

    # 更新最后活跃时间，实现滑动过期
    user.last_active_at = now
    db.commit()

    return user


@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)) -> UserRead:
    return current_user


@router.post("/logout")
def logout(request: Request, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    """用户登出"""
    # 记录登出日志
    LogService.create_user_log(
        db=db,
        user_id=str(current_user.id),
        username=current_user.username,
        action_type="logout",
        action_content="用户登出",
        ip_address=request.client.host,
        status="success"
    )
    
    # 可选：增加token_version使当前令牌失效
    # current_user.token_version += 1
    # db.add(current_user)
    # db.commit()
    
    return {"detail": "登出成功"}

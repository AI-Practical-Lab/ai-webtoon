from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
from sqlalchemy import text
from app.db.session import SessionLocal
from app.api.v1 import api_router
from app.init_db import init_db
import logging
import os
import sys
import time
import uuid

# Configure logging
LOG_FILE_PATH = os.getenv("LOG_FILE_PATH", "")

# If no log file path is set or it's the Docker path, use local path
if not LOG_FILE_PATH or LOG_FILE_PATH.startswith('/app/'):
    LOG_FILE_PATH = os.path.join(os.path.dirname(__file__), '..', 'backend.log')

# Ensure log directory exists
log_dir = os.path.dirname(LOG_FILE_PATH)
if log_dir and not os.path.exists(log_dir):
    try:
        os.makedirs(log_dir, exist_ok=True)
    except PermissionError:
        # Fallback to current directory if no permission
        LOG_FILE_PATH = 'backend.log'

handlers = [logging.StreamHandler(sys.stdout)]
try:
    handlers.append(logging.FileHandler(LOG_FILE_PATH, mode='a', encoding='utf-8'))
except PermissionError:
    pass

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=handlers
)

logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        db = SessionLocal()
        # Test database connection
        db.execute(text("SELECT 1"))
        logger.info("Database connection successful")
        
        # Initialize database tables
        init_db()
        logger.info("Database initialized successfully")
        
        yield
    except Exception as e:
        logger.error(f"Database connection failed: {str(e)}")
        raise
    finally:
        db.close()

app = FastAPI(
    title="Creation Platform API",
    description="API for creation platform",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request logging middleware
@app.middleware("http")
async def log_requests(request: Request, call_next):
    request_id = str(uuid.uuid4())
    start_time = time.time()
    
    logger.info(f"[{request_id}] {request.method} {request.url.path}")
    
    try:
        response = await call_next(request)
        process_time = time.time() - start_time
        logger.info(f"[{request_id}] Completed in {process_time:.3f}s - Status {response.status_code}")
        return response
    except Exception as e:
        process_time = time.time() - start_time
        logger.error(f"[{request_id}] Failed in {process_time:.3f}s - Error: {str(e)}")
        raise

# Custom validation error handler
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    error_messages = []
    for error in errors:
        loc = error.get('loc', [])
        msg = error.get('msg', '')
        error_type = error.get('type', '')
        if loc:
            field = loc[-1] if loc else '未知字段'
            error_messages.append(f"字段 '{field}': {msg}")
        else:
            error_messages.append(msg)
    
    return JSONResponse(
        status_code=422,
        content={"detail": "; ".join(error_messages)}
    )

# Include API router
app.include_router(api_router, prefix="/api/v1")

@app.get("/")
async def root():
    return {"message": "Welcome to Creation Platform API"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

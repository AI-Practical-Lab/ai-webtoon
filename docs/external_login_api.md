# 外部系统对接登录接口文档

## 1. 接口说明

本接口用于外部系统跳转到创作平台时实现自动登录。
外部系统通过AES加密传输用户名，创作平台解密后：
- 若用户存在，则直接登录。
- 若用户不存在，则自动创建用户（默认密码：123456），然后登录。

接口返回 Access Token 和 Refresh Token，外部系统需将其存储（如 LocalStorage），并在后续请求头中携带。

## 2. 接口定义

- **URL**: `/api/v1/auth/external_login`
- **Method**: `POST`
- **Content-Type**: `application/json`

### 2.1 请求参数

| 参数名 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| encrypted_username | string | 是 | AES加密后的用户名（Base64编码） |

### 2.2 加密算法说明

- **算法**: AES-128-CBC
- **填充**: PKCS7
- **密钥 (Key)**: 16字节 (需在双方配置一致)
- **向量 (IV)**: 16字节 (随机生成，拼接到密文头部)
- **数据格式**: `Base64(IV + Ciphertext)`

**加密步骤 (伪代码):**
1. 生成随机 IV (16 bytes)
2. 使用 Key 和 IV 初始化 AES Cipher (CBC模式)
3. 对用户名字符串进行 PKCS7 Padding
4. 加密得到 Ciphertext
5. 拼接 `IV + Ciphertext`
6. 对结果进行 Base64 编码，得到 `encrypted_username`

### 2.3 响应参数

成功 (HTTP 200):

```json
{
  "access_token": "eyJhbGciOiJIUzI1Ni...",
  "refresh_token": "eyJhbGciOiJIUzI1Ni...",
  "token_type": "bearer"
}
```

失败 (HTTP 400):

```json
{
  "detail": "解密失败: ..."
}
```

## 3. 代码示例 (Python)

```python
import base64
import os
import requests
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.backends import default_backend

# 配置信息 (需与服务端一致)
# 示例 Key: 32个Hex字符 (16 bytes)
AES_KEY_HEX = "5f4dcc3b5aa765d61d8327deb882cf98"
API_URL = "http://localhost:8002/api/v1/auth/external_login"

def encrypt_username(username: str, key_hex: str) -> str:
    key = bytes.fromhex(key_hex)
    iv = os.urandom(16)
    
    padder = padding.PKCS7(128).padder()
    padded_data = padder.update(username.encode('utf-8')) + padder.finalize()
    
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv), backend=default_backend())
    encryptor = cipher.encryptor()
    ciphertext = encryptor.update(padded_data) + encryptor.finalize()
    
    # Return Base64(IV + Ciphertext)
    return base64.b64encode(iv + ciphertext).decode('utf-8')

def auto_login(username):
    encrypted = encrypt_username(username, AES_KEY_HEX)
    print(f"Encrypted username: {encrypted}")
    
    response = requests.post(API_URL, json={"encrypted_username": encrypted})
    if response.status_code == 200:
        print("Login Success:", response.json())
    else:
        print("Login Failed:", response.text)

if __name__ == "__main__":
    auto_login("test_external_user")
```

## 4. 常见问题

1. **解密失败**: 请检查 Key 是否一致，以及 IV 是否正确拼接到密文头部。
2. **Padding Error**: 确保使用 PKCS7 Padding，块大小为 128 bit (16 bytes)。

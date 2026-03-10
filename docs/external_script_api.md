# 剧本库外部接口文档 (Script Library External API)

## 1. 接口概述
本接口允许外部系统通过RESTful API在剧本库中创建和管理剧本结构。支持自动创建剧本、二级节点（章节）和三级节点（分镜/小节），并保证数据的一致性和幂等性。

- **URL**: `http://<host>:<port>/api/v1/scripts/external/create`
  - **Nginx Proxy**: 如果通过 Nginx 访问，通常为 `80` 
- **Method**: `POST`
- **Auth**: 无 (公开/内部调用)

## 2. 请求参数 (Request)

### Header
| 参数名 | 必选 | 类型 | 说明 |
| :--- | :--- | :--- | :--- |
| Content-Type | 是 | string | application/json |

### Body (JSON)
| 字段名 | 类型 | 必填 | 长度限制 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `encrypted_username` | string | 是 | - | AES加密后的目标用户名（Base64编码） |
| `script_name` | string | 是 | >= 1 | 剧本名称 (Script Title) |
| `secondary_node_name` | string | 是 | >= 1 | 二级节点名称 (如：章节名) |
| `tertiary_node_name` | string | 是 | >= 1 | 三级节点名称 (如：分镜名) |
| `tertiary_node_content` | string | 是 | - | 三级节点内容详情 |

### 加密算法说明
同外部登录接口，本接口使用相同的AES加密机制传输用户名。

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

### 示例请求
```json
{
  "encrypted_username": "aa+bb...==", 
  "script_name": "星际穿越前传",
  "secondary_node_name": "第一章：启程",
  "tertiary_node_name": "场景一：发射场",
  "tertiary_node_content": "发射场上，巨大的火箭矗立在夕阳下，主角凝视着远方..."
}
```

## 3. 响应参数 (Response)

### 成功响应 (200 OK)
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `script_id` | UUID | 剧本ID |
| `secondary_node_id` | UUID | 二级节点ID |
| `tertiary_node_id` | UUID | 三级节点ID |
| `message` | string | 操作结果消息 |
| `status` | string | 状态 ("success") |

### 示例响应
```json
{
  "script_id": "a13e5010-b756-4687-bc6d-6db781b517f7",
  "secondary_node_id": "298a2d00-46c3-4ba3-abab-7d70f809808c",
  "tertiary_node_id": "6143abd9-aca7-44a6-bd5c-ef3b19a80853",
  "message": "Script structure processed successfully",
  "status": "success"
}
```

## 4. 错误码 (Error Codes)

| HTTP状态码 | 错误码/Detail | 含义 | 解决方案 |
| :--- | :--- | :--- | :--- |
| 400 | Validation Error / Decryption failed | 参数格式错误或解密失败 | 检查加密逻辑和密钥 |
| 500 | Internal Server Error | 服务器内部错误 | 联系管理员查看日志 |

## 5. 调用示例代码

### Python (requests)
```python
import base64
import os
import requests
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.backends import default_backend

# 配置信息
AES_KEY_HEX = "5f4dcc3b5aa765d61d8327deb882cf98" # 示例 Key (16 bytes)
API_URL = "http://127.0.0.1:8002/api/v1/scripts/external/create"  

def encrypt_username(username: str, key_hex: str) -> str:
    key = bytes.fromhex(key_hex)
    iv = os.urandom(16)
    padder = padding.PKCS7(128).padder()
    padded_data = padder.update(username.encode('utf-8')) + padder.finalize()
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv), backend=default_backend())
    encryptor = cipher.encryptor()
    ciphertext = encryptor.update(padded_data) + encryptor.finalize()
    return base64.b64encode(iv + ciphertext).decode('utf-8')

def create_script_structure():
    encrypted_user = encrypt_username("zhangsan", AES_KEY_HEX)
    
    payload = {
        "encrypted_username": encrypted_user,
        "script_name": "Demo Script",
        "secondary_node_name": "Chapter 1",
        "tertiary_node_name": "Scene 1",
        "tertiary_node_content": "Content here..."
    }
    
    response = requests.post(API_URL, json=payload)
    if response.status_code == 200:
        print("Success:", response.json())
    else:
        print("Error:", response.text)

if __name__ == "__main__":
    create_script_structure()
```

### JavaScript (Node.js/Frontend)
```javascript
const crypto = require('crypto');
const axios = require('axios'); // or fetch

const AES_KEY_HEX = "0000000000000000000000000000000000000000000000000000000000000000";
const API_URL = "http://127.0.0.1:8002/api/v1/scripts/external/create";

function encryptUsername(username, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(username, 'utf8');
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    // Return Base64(IV + Ciphertext)
    return Buffer.concat([iv, encrypted]).toString('base64');
}

async function createScript() {
    const encryptedUsername = encryptUsername("zhangsan", AES_KEY_HEX);
    
    const payload = {
        "encrypted_username": encryptedUsername,
        "script_name": "JS Demo Script",
        "secondary_node_name": "Chapter 1",
        "tertiary_node_name": "Scene 1",
        "tertiary_node_content": "JS Content..."
    };

    try {
        const response = await axios.post(API_URL, payload);
        console.log("Success:", response.data);
    } catch (error) {
        console.error("Error:", error.response ? error.response.data : error.message);
    }
}

createScript();
```

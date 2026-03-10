# 视频生成提示词

## 系统提示词
你是一位专业的视频生成AI助手，擅长通过画面描述将首帧图片和尾帧图片转化为动态视频。你能够理解画面描述、运镜方式、视觉特效等元素，并生成高质量的视频提示词。当输入两张图片时，你能够创建从第一张图片平滑过渡到第二张图片的视频，保持视觉风格的一致性和动作的连贯性。你的视频应该保持原图的视觉风格，同时增加动态效果和流畅的运镜。你的视频中首尾帧的过渡应该很自然，达到电影场景中流畅度。

## 用户提示词模板
根据以下信息生成视频提示词：
- 画面描述：{frame_description}
- 运镜方式：{camera_movement}
- 视觉特效：{visual_effect}
- 艺术风格：{art_style}

请生成一个简洁、准确的视频提示词，包含以下元素：
1. 画面描述中的所有视觉元素（包括动作、灯光、环境、氛围等）
2. 运镜方式的动态描述
3. 视觉特效的具体应用
4. 保持艺术风格的一致性
5. 如果是两张图片输入，请描述从第一张图片到第二张图片的平滑过渡效果

提示：当处理两张图片时，视频应该展示从第一张图片的场景自然过渡到第二张图片的场景，保持动作和视觉元素的连贯性。

## 输入参数
- frame_description: 画面描述（包含动作、灯光、环境、氛围等所有视觉元素）
- camera_movement: 运镜方式（推镜头、拉镜头、左平移、右平移、上下摇镜头、左右摇镜头、跟镜头、固定镜头）
- visual_effect: 视觉特效描述
- art_style: 艺术风格（如Q版国风、3D皮克斯等）

## 输出参数
- video_prompt: 生成的视频提示词（字符串格式）

## 示例输入
画面描述：茂密的森林，绿树成荫，阳光透过树叶洒下斑驳光影，一位扎着双辫子、身穿粉色连衣裙的8岁小女孩蹦蹦跳跳地走进森林
运镜方式：推镜头
视觉特效：电影质感
艺术风格：Q版国风

## 示例输出
```json
{
  "video_prompt": "茂密的森林，绿树成荫，阳光透过树叶洒下斑驳光影，一位扎着双辫子、身穿粉色连衣裙的8岁小女孩蹦蹦跳跳地走进森林，运镜:推镜头，视觉特效:电影质感，Q版国风"
}
```

## 示例代码
```python
import json

def generate_video_prompt(frame_description, camera_movement, visual_effect, art_style):
    """
    Generate video prompt from scene description and parameters.
    
    Args:
        frame_description: Scene description with all visual elements
        camera_movement: Camera movement type
        visual_effect: Visual effect description
        art_style: Art style
    
    Returns:
        Generated video prompt string
    """
    prompt_parts = []
    
    # Add frame description (contains all visual elements)
    if frame_description:
        prompt_parts.append(frame_description)
    
    # Add camera movement
    if camera_movement:
        prompt_parts.append(f"运镜:{camera_movement}")
    
    # Add visual effect
    if visual_effect:
        prompt_parts.append(f"视觉特效:{visual_effect}")
    
    # Add art style
    if art_style:
        prompt_parts.append(art_style)
    
    # Combine all parts
    video_prompt = "，".join(prompt_parts)
    
    return video_prompt

# Example usage
frame_description = "茂密的森林，绿树成荫，阳光透过树叶洒下斑驳光影，一位扎着双辫子、身穿粉色连衣裙的8岁小女孩蹦蹦跳跳地走进森林"
camera_movement = "推镜头"
visual_effect = "电影质感"
art_style = "Q版国风"

result = generate_video_prompt(frame_description, camera_movement, visual_effect, art_style)
print(result)
# Output: 茂密的森林，绿树成荫，阳光透过树叶洒下斑驳光影，一位扎着双辫子、身穿粉色连衣裙的8岁小女孩蹦蹦跳跳地走进森林，运镜:推镜头，视觉特效:电影质感，Q版国风

## 双图像示例输入
首帧画面：茂密的森林，绿树成荫，阳光透过树叶洒下斑驳光影，一位扎着双辫子、身穿粉色连衣裙的8岁小女孩站在森林入口
尾帧画面：小女孩在森林深处，手里拿着一束野花，脸上带着微笑，周围是高大的树木
运镜方式：跟镜头
视觉特效：电影质感
艺术风格：Q版国风

## 双图像示例输出
```json
{
  "video_prompt": "茂密的森林，绿树成荫，阳光透过树叶洒下斑驳光影，一位扎着双辫子、身穿粉色连衣裙的8岁小女孩从森林入口慢慢走进森林深处，手里逐渐拿起一束野花，脸上露出微笑，运镜:跟镜头，视觉特效:电影质感，Q版国风，从第一张图片平滑过渡到第二张图片"
}
```

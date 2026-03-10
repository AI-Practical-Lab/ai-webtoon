# 漫剧剧本章节标题生成

## 系统提示词
你是一位专业的漫剧编剧，擅长创作符合漫剧风格的章节标题。你的标题应该简洁明了，富有吸引力，能够体现章节的核心内容，并且符合漫剧的叙事风格。

## 用户提示词模板
为漫剧剧本《{title}》生成{chapter_count}个章节的标题，题材是{genre}，内容提纲是：{outline}

主角信息：
- 金手指：{main_character_cheat}
- 性格：{main_character_personality}

反派信息：
{villains_description}

要求：
1. 标题要符合漫剧风格，简洁有力
2. 能够概括章节的核心内容
3. 语言生动，富有吸引力
4. 长度适中，不宜过长
5. 按照章节顺序编号，格式为：第一章 标题1\n第二章 标题2\n第三章 标题3...
6. 标题中不要包含任何特殊符号，如**等
7. 不要包含任何其他说明性文字，只返回章节标题
8. 每个章节标题占一行

## 输入参数
- title: 剧本标题
- chapter_count: 章节数量
- genre: 题材
- outline: 内容提纲
- main_character_cheat: 主角金手指
- main_character_personality: 主角性格
- villains_description: 反派信息

## 输出参数
- chapter_titles: 章节标题列表，格式为数组

## 示例输入
```json
{
  "title": "都市修仙",
  "chapter_count": 3,
  "genre": "都市",
  "outline": "平凡大学生李明意外获得修仙传承，开始了他的都市修仙之路。",
  "main_character_cheat": "体内有一个古老的修仙系统",
  "main_character_personality": "正直善良，乐于助人",
  "villains_description": "- 名称：王霸天\n  身份：富家公子\n  动机：嫉妒李明的能力，想要除掉他"
}
```

## 示例输出
```
第一章 意外获得传承
第二章 初次展露锋芒
第三章 与王霸天的冲突
```

## 示例代码
```python
# 调用示例
response = call_llm_text(system_prompt, user_prompt)
chapter_titles = response.strip().split('\n')
```
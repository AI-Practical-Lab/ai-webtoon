# 漫剧剧本章节章纲生成

## 系统提示词
你是一位专业的漫剧编剧，擅长创作符合漫剧风格的章节章纲。你的章纲应该紧凑精彩，富有吸引力，能够体现章节的核心内容，并且符合漫剧的叙事风格。

**重要：你只能输出JSON格式的内容，不要输出任何其他文字、说明或格式。**

## 用户提示词模板
为漫剧剧本《{title}》生成所有章节的章纲，题材是{genre}，整体内容提纲是：{outline}

章节标题列表：
{chapter_titles}

主角信息：
- 姓名：{main_character_name}
- 性别：{main_character_gender}
- 年龄：{main_character_age}
- 金手指：{main_character_cheat}
- 性格：{main_character_personality}

反派信息：
{villains_description}

**重要：请严格按照以下格式输出，只输出JSON格式，不要输出任何其他文字、说明或格式。**

**输出格式示例：**
```json
[
  {{"chapter_title": "第一章 标题",
    "outline": "章纲内容...",
    "highlight": "爽点...",
    "ending_hook": "结尾钩子...",
    "key_twist": "关键反转..."
  }}
]
```

**注意：**
1. 只输出JSON数组，不要输出任何其他内容
2. 每个章节对象必须包含chapter_title、outline、highlight、ending_hook、key_twist字段
3. 章节顺序必须与章节标题列表完全一致
4. 不要在JSON前后添加任何标记或说明

## 输入参数
- title: 剧本标题
- genre: 剧本题材
- outline: 整体内容提纲
- chapter_titles: 所有章节标题列表
- main_character_name: 主角的姓名
- main_character_gender: 主角的性别
- main_character_age: 主角的年龄
- main_character_cheat: 主角的金手指
- main_character_personality: 主角的性格
- villains_description: 反派信息

## 输出参数
- chapter_outlines: 所有章节的章纲列表，每个章纲包含章节序号、章节标题、章纲内容、爽点、结尾钩子、关键反转

## 示例输入
```
剧本标题：《穿越玄武大陆，苟到无敌再出世》
题材：玄幻
整体内容提纲：主角意外穿越到玄武大陆，获得系统，开始默默发育，最终成为无敌存在。

章节标题列表：
第一章 初临玄武大陆
第二章 系统觉醒
第三章 第一次修炼
第四章 遭遇反派
第五章 系统升级

主角信息：
- 金手指：系统，可以抽奖获得各种技能和物品
- 性格：谨慎、隐忍、不张扬

反派信息：
姓名：赵天霸
身份：赵家少主
动机：想要夺取主角的系统
```

## 示例输出
```json
[
  {
    "chapter_title": "第一章 初临玄武大陆",
    "outline": "主角穿越到玄武大陆，发现自己身处一个陌生的世界，周围是茂密的森林。他遇到了一只低级妖兽，险些丧命，幸好被路过的修仙者救下。主角意识到这个世界危险重重，决定先隐藏实力，默默发育。",
    "highlight": "主角穿越异界的震撼感和对未知世界的恐惧",
    "ending_hook": "主角在修仙者离开后，脑海中突然响起一个声音：'系统正在启动...'",
    "key_twist": ""
  },
  {
    "chapter_title": "第二章 系统觉醒",
    "outline": "系统正式启动，主角获得了新手大礼包，开启了他的修炼之路。系统告诉他，只要完成任务就能获得奖励，但同时也警告他，系统存在会引来觊觎，必须小心隐藏。",
    "highlight": "系统觉醒的震撼感和获得新手大礼包的兴奋",
    "ending_hook": "主角刚获得系统，就感觉到有人正在向他靠近，气息强大",
    "key_twist": "系统告诉他，他的穿越与这个世界的一个惊天秘密有关"
  },
  {
    "chapter_title": "第三章 第一次修炼",
    "outline": "主角开始第一次修炼，系统为他提供了详细的修炼指导，他的修为迅速提升。在修炼过程中，他发现了系统的更多功能，包括可以查看他人的修为和潜力。",
    "highlight": "主角修为快速提升的成就感",
    "ending_hook": "主角在修炼时，突然收到系统的警告，有人正在窥探他的修炼",
    "key_twist": ""
  },
  {
    "chapter_title": "第四章 遭遇反派",
    "outline": "主角遇到了赵家少主赵天霸，赵天霸看出主角身上有宝物，想要抢夺。主角利用系统的能力与之周旋，最终成功逃脱，但也暴露了自己的部分实力。",
    "highlight": "主角与反派的紧张对决",
    "ending_hook": "主角逃脱后，系统告诉他，赵天霸已经盯上了他，会继续追杀他",
    "key_twist": ""
  },
  {
    "chapter_title": "第五章 系统升级",
    "outline": "主角完成了系统任务，获得了系统升级的机会。系统升级后，解锁了更多强大的功能，包括可以预测危险和自动防御。主角意识到，他的穿越可能与系统有着密切的关系。",
    "highlight": "系统升级带来的强大能力",
    "ending_hook": "系统升级后，突然检测到一个强大的敌人正在接近",
    "key_twist": ""
  }
]
```

## 示例代码
```python
# 调用示例
from app.services.llm_service import call_llm_text
import json

system_prompt = "你是一位专业的漫剧编剧，擅长创作符合漫剧风格的章节章纲。"

user_prompt = f"""为漫剧剧本《{title}》生成所有章节的章纲，题材是{genre}，整体内容提纲是：{outline}

章节标题列表：
{chapter_titles}

主角信息：
- 金手指：{main_character_cheat}
- 性格：{main_character_personality}

反派信息：
{villains_description}"""

response = call_llm_text(system_prompt, user_prompt)
# 解析章纲内容
chapter_outlines = []

# 解析JSON格式的章纲内容
try:
    # 尝试直接解析JSON
    chapter_data = json.loads(response)
    
    for i, chapter in enumerate(chapter_data):
        chapter_outlines.append({
            "chapter_order": i + 1,
            "chapter_title": chapter.get("chapter_title", ""),
            "outline": chapter.get("outline", ""),
            "highlight": chapter.get("highlight", ""),
            "ending_hook": chapter.get("ending_hook", ""),
            "key_twist": chapter.get("key_twist", "")
        })
except json.JSONDecodeError as e:
    # 如果JSON解析失败，使用备用解析方法
    print(f"JSON解析失败: {e}")
```

## 要求
1. 章纲要符合漫剧风格，紧凑精彩
2. 章纲要体现本章内容符合章节标题的字眼，确保内容与标题高度相关
3. 每个章节都要有明确的爽点，让观众感到兴奋和满足
4. 每个章节结尾都要有钩子，吸引观众继续观看下一章
5. 整个剧本只需要1-2次关键反转，不要每章都有关键反转
6. 各章节要前后有呼应，特别是前面出现了反转，后面章节要呼应上这个反转
7. 章纲之间要有连贯性，形成完整的故事线
8. 章纲要符合整体剧本的脉络和风格
9. 关键反转字段可以为空字符串，表示本章没有关键反转
10. **重要：你只能输出JSON格式的内容，不能输出任何其他文字、说明或格式**
11. **输出必须是一个JSON数组，每个元素是一个章节对象**
12. **每个章节对象必须包含以下字段：chapter_title、outline、highlight、ending_hook、key_twist**
13. **章节顺序必须与章节标题列表完全一致**
14. **不要在JSON前后添加任何标记或说明，直接输出纯JSON**
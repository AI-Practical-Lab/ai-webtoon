import sys
import logging
from sqlalchemy import text
from app.db.session import engine, SessionLocal
from app.models import Script, Chapter

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def migrate_database():
    """
    数据库迁移脚本：
    1. 创建新的chapters表
    2. 将现有scripts表中的chapters JSONB字段数据迁移到新的chapters表
    3. 删除scripts表中的chapters字段
    """
    db = SessionLocal()
    try:
        logger.info("开始数据库迁移...")
        
        # 1. 创建新的chapters表
        logger.info("创建chapters表...")
        Chapter.__table__.create(engine, checkfirst=True)
        logger.info("chapters表创建成功")
        
        # 2. 迁移数据
        logger.info("开始迁移数据...")
        scripts = db.query(Script).all()
        
        migrated_count = 0
        for script in scripts:
            if script.chapters and isinstance(script.chapters, list):
                logger.info(f"处理剧本: {script.title} (ID: {script.id})")
                
                for chapter_data in script.chapters:
                    if isinstance(chapter_data, dict):
                        chapter = Chapter(
                            script_id=script.id,
                            title=chapter_data.get("title", ""),
                            order=chapter_data.get("order", 0),
                            outline=chapter_data.get("outline"),
                            content=chapter_data.get("content"),
                            highlight=chapter_data.get("highlight"),
                            ending_hook=chapter_data.get("ending_hook"),
                            key_twist=chapter_data.get("key_twist")
                        )
                        db.add(chapter)
                        logger.info(f"  添加章节: {chapter.title} (order: {chapter.order})")
                
                migrated_count += 1
        
        db.commit()
        logger.info(f"数据迁移完成，共迁移 {migrated_count} 个剧本的章节数据")
        
        # 3. 删除scripts表中的chapters字段
        logger.info("删除scripts表中的chapters字段...")
        with engine.connect() as conn:
            conn.execute(text("ALTER TABLE scripts DROP COLUMN IF EXISTS chapters"))
            conn.commit()
        logger.info("scripts表中的chapters字段删除成功")
        
        logger.info("数据库迁移完成！")
        
    except Exception as e:
        db.rollback()
        logger.error(f"数据库迁移失败: {str(e)}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    try:
        migrate_database()
        sys.exit(0)
    except Exception as e:
        logger.error(f"迁移脚本执行失败: {str(e)}")
        sys.exit(1)

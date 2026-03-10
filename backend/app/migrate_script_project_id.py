import sys
import logging
from sqlalchemy import text
from app.db.session import engine, SessionLocal

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def migrate_database():
    """
    数据库迁移脚本：
    1. 修改 scripts 表的 project_id 字段为可空
    2. 修改外键约束为 ON DELETE SET NULL
    """
    db = SessionLocal()
    try:
        logger.info("开始数据库迁移...")
        
        # 1. 修改 project_id 字段为可空
        logger.info("修改 scripts 表的 project_id 字段为可空...")
        with engine.connect() as conn:
            # 先删除外键约束
            conn.execute(text("ALTER TABLE scripts DROP CONSTRAINT IF EXISTS scripts_project_id_fkey"))
            # 修改字段为可空
            conn.execute(text("ALTER TABLE scripts ALTER COLUMN project_id DROP NOT NULL"))
            # 添加新的外键约束，设置 ON DELETE SET NULL
            conn.execute(text("ALTER TABLE scripts ADD CONSTRAINT scripts_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL"))
            conn.commit()
        logger.info("scripts 表的 project_id 字段修改成功")
        
        logger.info("数据库迁移完成！")
        
    except Exception as e:
        db.rollback()
        logger.error(f"数据库迁移失败: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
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
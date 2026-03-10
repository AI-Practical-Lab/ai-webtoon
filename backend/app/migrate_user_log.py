import sys
import logging
from app.db.session import engine
from app.models import UserLog

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def migrate_database():
    """
    数据库迁移脚本：
    创建新的user_logs表
    """
    try:
        logger.info("开始数据库迁移...")
        
        # 使用应用配置的数据库连接
        # 这样当应用在Docker容器中运行时，也能正确连接到数据库
        
        # 创建新的user_logs表
        logger.info("创建user_logs表...")
        UserLog.__table__.create(engine, checkfirst=True)
        logger.info("user_logs表创建成功")
        
        logger.info("数据库迁移完成！")
        
    except Exception as e:
        logger.error(f"数据库迁移失败: {str(e)}")
        raise


if __name__ == "__main__":
    try:
        migrate_database()
        sys.exit(0)
    except Exception as e:
        logger.error(f"迁移脚本执行失败: {str(e)}")
        sys.exit(1)

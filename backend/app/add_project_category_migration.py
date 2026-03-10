import logging
from sqlalchemy import text
from app.db.session import SessionLocal

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def migrate():
    db = SessionLocal()
    try:
        logger.info("Adding asset_category_id column to projects table...")
        # Check if column exists
        try:
            db.execute(text("SELECT asset_category_id FROM projects LIMIT 1"))
            logger.info("Column asset_category_id already exists.")
        except Exception:
            db.rollback() # Rollback the failed SELECT
            # Add column
            db.execute(text("ALTER TABLE projects ADD COLUMN asset_category_id UUID"))
            # Add foreign key constraint
            db.execute(text("ALTER TABLE projects ADD CONSTRAINT fk_projects_asset_categories FOREIGN KEY (asset_category_id) REFERENCES asset_categories(id)"))
            db.commit()
            logger.info("Column asset_category_id added successfully.")
            
    except Exception as e:
        logger.error(f"Migration failed: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    migrate()

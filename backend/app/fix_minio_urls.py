import logging
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.db.session import SessionLocal
from app.models.scene import Scene
from app.models.project import Project
from app.models.asset import Asset

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def fix_urls():
    db: Session = SessionLocal()
    try:
        logger.info("Starting URL migration...")
        
        # Define replacements
        replacements = [
            ("http://localhost:9002", "/oss"),
            ("http://127.0.0.1:9002", "/oss"),
        ]
        
        total_updates = 0
        
        # 1. Update Scenes
        scenes = db.query(Scene).all()
        for scene in scenes:
            updated = False
            if scene.image_url:
                for old, new in replacements:
                    if old in scene.image_url:
                        scene.image_url = scene.image_url.replace(old, new)
                        updated = True
            if scene.video_url:
                for old, new in replacements:
                    if old in scene.video_url:
                        scene.video_url = scene.video_url.replace(old, new)
                        updated = True
            if updated:
                total_updates += 1

        # 2. Update Projects
        projects = db.query(Project).all()
        for project in projects:
            updated = False
            if project.video_url:
                for old, new in replacements:
                    if old in project.video_url:
                        project.video_url = project.video_url.replace(old, new)
                        updated = True
            if updated:
                total_updates += 1
                
        # 3. Update Assets
        assets = db.query(Asset).all()
        for asset in assets:
            updated = False
            if asset.image_url:
                for old, new in replacements:
                    if old in asset.image_url:
                        asset.image_url = asset.image_url.replace(old, new)
                        updated = True
            if updated:
                total_updates += 1

        db.commit()
        logger.info(f"Migration completed. Updated {total_updates} records.")
        
    except Exception as e:
        logger.error(f"Migration failed: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    fix_urls()

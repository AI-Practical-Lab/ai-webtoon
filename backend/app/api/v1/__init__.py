from fastapi import APIRouter
from app.api.v1 import auth, projects, scenes, tasks, admin, assets, promo_video, covers, user, logs

api_router = APIRouter()

api_router.include_router(auth.router, tags=["auth"])
api_router.include_router(projects.router, tags=["projects"])
api_router.include_router(scenes.router, tags=["scenes"])
api_router.include_router(tasks.router, tags=["tasks"])
api_router.include_router(admin.router, tags=["admin"])
api_router.include_router(user.router, tags=["user"])
api_router.include_router(assets.router, tags=["assets"])
api_router.include_router(promo_video.router, tags=["promo-video"])
api_router.include_router(covers.router, tags=["covers"])
api_router.include_router(logs.router, tags=["logs"])
from app.api.v1.endpoints import scripts, characters
api_router.include_router(scripts.router, prefix="/scripts", tags=["scripts"])
api_router.include_router(characters.router, prefix="/characters", tags=["characters"])

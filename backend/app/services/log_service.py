from datetime import datetime
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
from app.models.user_log import UserLog
from app.models.user import User

class LogService:
    @staticmethod
    def create_user_log(
        db: Session,
        user_id: str,
        username: str,
        action_type: str,
        action_content: str,
        ip_address: str,
        status: str = "success",
        details: Optional[Dict[str, Any]] = None
    ) -> UserLog:
        """创建用户操作日志"""
        log = UserLog(
            user_id=user_id,
            username=username,
            action_type=action_type,
            action_content=action_content,
            ip_address=ip_address,
            status=status,
            details=details
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return log

    @staticmethod
    def get_user_logs(
        db: Session,
        skip: int = 0,
        limit: int = 100,
        user_id: Optional[str] = None,
        action_type: Optional[str] = None,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None
    ) -> list[UserLog]:
        """获取用户操作日志"""
        query = db.query(UserLog)
        
        if user_id:
            query = query.filter(UserLog.user_id == user_id)
        if action_type:
            query = query.filter(UserLog.action_type == action_type)
        if start_time:
            query = query.filter(UserLog.created_at >= start_time)
        if end_time:
            query = query.filter(UserLog.created_at <= end_time)
        
        return query.order_by(UserLog.created_at.desc()).offset(skip).limit(limit).all()

    @staticmethod
    def get_user_login_duration(
        db: Session,
        user_id: str,
        days: int = 7
    ) -> Dict[str, float]:
        """获取用户近几天的登录时长（分钟）"""
        from datetime import timedelta, datetime, timezone
        from sqlalchemy import func
        
        # 近N天指过去N天，不包含当天
        # 例如：今天是3月6日，近7天指2月27日-3月5日（共7天）
        end_date = datetime.now(timezone.utc) - timedelta(days=1)  # 昨天
        start_date = end_date - timedelta(days=days-1)  # 往前推N-1天，共N天
        
        # 查询登录和登出记录（只查询到昨天为止的数据，不包含当天）
        logs = db.query(UserLog).filter(
            UserLog.user_id == user_id,
            UserLog.action_type.in_(["login", "logout"]),
            UserLog.created_at >= start_date,
            UserLog.created_at <= end_date + timedelta(days=1)  # 包含昨天的数据
        ).order_by(UserLog.created_at).all()
        
        # 计算每天的登录时长
        daily_duration = {}
        current_login = None
        
        for log in logs:
            if log.action_type == "login":
                current_login = log.created_at
            elif log.action_type == "logout" and current_login:
                # 计算登录和登出之间的时长
                login_time = current_login
                logout_time = log.created_at
                
                # 如果登录和登出在同一天
                if login_time.date() == logout_time.date():
                    date_key = login_time.strftime("%Y-%m-%d")
                    duration = (logout_time - login_time).total_seconds() / 60
                    if date_key not in daily_duration:
                        daily_duration[date_key] = 0
                    daily_duration[date_key] += duration
                else:
                    # 计算登录当天的时长（从登录时间到当天结束）
                    login_day_end = datetime.combine(login_time.date(), datetime.max.time()).replace(tzinfo=timezone.utc)
                    login_day_duration = (login_day_end - login_time).total_seconds() / 60
                    login_date_key = login_time.strftime("%Y-%m-%d")
                    if login_date_key not in daily_duration:
                        daily_duration[login_date_key] = 0
                    daily_duration[login_date_key] += login_day_duration
                    
                    # 计算中间天数的完整24小时
                    current_date = login_time.date() + timedelta(days=1)
                    while current_date < logout_time.date():
                        date_key = current_date.strftime("%Y-%m-%d")
                        if date_key not in daily_duration:
                            daily_duration[date_key] = 0
                        daily_duration[date_key] += 24 * 60  # 24小时 = 1440分钟
                        current_date += timedelta(days=1)
                    
                    # 计算登出当天的时长（从当天开始到登出时间）
                    logout_day_start = datetime.combine(logout_time.date(), datetime.min.time()).replace(tzinfo=timezone.utc)
                    logout_day_duration = (logout_time - logout_day_start).total_seconds() / 60
                    logout_date_key = logout_time.strftime("%Y-%m-%d")
                    if logout_date_key not in daily_duration:
                        daily_duration[logout_date_key] = 0
                    daily_duration[logout_date_key] += logout_day_duration
                
                current_login = None
        
        # 补全缺失的日期（只包含 start_date 到 end_date-1 天，共 days 天）
        for i in range(days):
            date_key = (start_date + timedelta(days=i)).strftime("%Y-%m-%d")
            if date_key not in daily_duration:
                daily_duration[date_key] = 0
        
        return daily_duration

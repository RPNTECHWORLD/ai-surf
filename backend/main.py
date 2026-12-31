# pyrefly: ignore [missing-import]
from fastapi import FastAPI, HTTPException, UploadFile, File, Depends, Header, Request, BackgroundTasks
from fastapi.responses import JSONResponse
# pyrefly: ignore [missing-import]
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
import re
import uuid
import shutil
import subprocess
import threading
# pyrefly: ignore [missing-import]
from pydantic import BaseModel
from typing import Optional, List, Union, Any, Dict
from datetime import datetime, date, timedelta
import json
import boto3
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

# ─── SQLAlchemy Setup ────────────────────────────────────────────────────────
from sqlalchemy import (
    create_engine, Column, Integer, String, Text,
    DateTime, Date, ForeignKey, func, Float, Boolean, or_, and_, text, inspect
)
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship, Session as OrmSession

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:eric%402004@localhost:5432/surfing_db")

if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

try:
    if DATABASE_URL.startswith("sqlite"):
        if "sqlite:///" in DATABASE_URL:
            db_path = DATABASE_URL.replace("sqlite:///", "")
            if not os.path.isabs(db_path):
                abs_db = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), db_path))
                DATABASE_URL = f"sqlite:///{abs_db.replace(os.sep, '/')}"
        engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
    else:
        if "amazonaws.com" in DATABASE_URL:
            from urllib.parse import urlparse
            from sqlalchemy import event
            import boto3
            
            parsed = urlparse(DATABASE_URL)
            db_host = parsed.hostname
            db_port = parsed.port or 5432
            db_user = parsed.username or "postgres"
            db_name = parsed.path.lstrip("/")
            
            connection_uri = f"postgresql+psycopg2://{db_user}@{db_host}:{db_port}/{db_name}"
            engine = create_engine(
                connection_uri,
                connect_args={
                    "sslmode": "require",
                    "connect_timeout": 30,
                    "keepalives": 1,
                    "keepalives_idle": 30,
                    "keepalives_interval": 10,
                    "keepalives_count": 5
                },
                pool_pre_ping=True,
                pool_recycle=300,
                pool_size=10,
                max_overflow=20
            )
            
            rds_auth_client = boto3.client("rds", region_name=os.getenv("AWS_REGION", "us-east-1"))

            @event.listens_for(engine, "do_connect")
            def provide_token(dialect, conn_rec, cargs, cparams):
                token = rds_auth_client.generate_db_auth_token(
                    DBHostname=db_host,
                    Port=db_port,
                    DBUsername=db_user,
                    Region=os.getenv("AWS_REGION", "us-east-1")
                )
                cparams["password"] = token

            # Verify connection and ensure non-destructive columns exist
            with engine.connect() as test_conn:
                try:
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS school_name VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS school_id INTEGER;"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by_school BOOLEAN DEFAULT FALSE;"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_head_coach BOOLEAN DEFAULT FALSE;"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS guest_role VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE users ALTER COLUMN guest_role DROP DEFAULT;"))
                    test_conn.execute(text("UPDATE users SET guest_role = NULL WHERE role != 'guest_admin';"))
                    test_conn.execute(text("UPDATE users SET approval_status = 'approved' WHERE role IN ('admin', 'superadmin');"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS deletion_scheduled_at TIMESTAMP;"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_plain VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR DEFAULT 'email';"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS social_id VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS image VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS logo VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS poster_url VARCHAR(500) DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS services_json TEXT DEFAULT '[]';"))
                    test_conn.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS certificate_json TEXT DEFAULT '{}';"))
                    test_conn.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS dob VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS age INTEGER;"))
                    test_conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS attendance VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS instructor_ids VARCHAR DEFAULT '[]';"))
                    test_conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS group_name VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS student_name VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS guest_name VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS image_url VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS is_head_coach BOOLEAN DEFAULT FALSE;"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS intro_video VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS price DOUBLE PRECISION DEFAULT 100.0;"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS languages TEXT DEFAULT '[\"English\"]';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS invite_token VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_details TEXT DEFAULT '[]';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_preference VARCHAR DEFAULT 'WhatsApp Text';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN DEFAULT FALSE;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS swimming_ability VARCHAR DEFAULT 'Swimmer';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS session_time VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS start_date VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS end_date VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS course_duration VARCHAR DEFAULT '3 Days Course';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_count INTEGER DEFAULT 0;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS dob VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS age INTEGER;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS gender VARCHAR DEFAULT 'Male';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS division VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS stance VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS surf_stats TEXT DEFAULT '{}';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS performance_logs TEXT DEFAULT '[]';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS school VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS is_head_coach BOOLEAN DEFAULT FALSE;"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS intro_video VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS price DOUBLE PRECISION DEFAULT 100.0;"))
                    test_conn.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS languages TEXT DEFAULT '[\"English\"]';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS invite_token VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_details TEXT DEFAULT '[]';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_preference VARCHAR DEFAULT 'WhatsApp Text';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN DEFAULT FALSE;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS swimming_ability VARCHAR DEFAULT 'Swimmer';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS session_time VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS start_date VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS end_date VARCHAR;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS course_duration VARCHAR DEFAULT '3 Days Course';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_count INTEGER DEFAULT 0;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS dob VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS age INTEGER;"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS gender VARCHAR DEFAULT 'Male';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS division VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS stance VARCHAR DEFAULT '';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS surf_stats TEXT DEFAULT '{}';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS performance_logs TEXT DEFAULT '[]';"))
                    test_conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS school VARCHAR DEFAULT '';"))
                    test_conn.execute(text("UPDATE users SET is_head_coach = FALSE WHERE role IN ('athlete', 'student', 'user') OR role NOT IN ('coach', 'head_coach');"))
                    test_conn.execute(text("UPDATE sessions SET type = 'Beginner' WHERE LOWER(type) = 'general' OR type IS NULL OR type = '';"))
                    test_conn.commit()
                except Exception as mig_err:
                    print(f"Notice: Non-destructive migration note ({mig_err}).")
        else:
            engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_recycle=300)
except Exception as err:
    print(f"Notice: AWS RDS Direct connection error ({err}).")
    DATABASE_URL = "sqlite:///./aisurf.db"
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

try:
    with engine.connect() as _c:
        if engine.dialect.name == "sqlite":
            u_cols = [row[1] for row in _c.execute(text("PRAGMA table_info(users)")).fetchall()]
            if "school_name" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN school_name VARCHAR DEFAULT '';"))
            if "school_id" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN school_id INTEGER;"))
            if "created_by_school" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN created_by_school BOOLEAN DEFAULT 0;"))
            if "is_active" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT 1;"))
            if "deletion_scheduled_at" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN deletion_scheduled_at TIMESTAMP;"))
            if "password_plain" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN password_plain VARCHAR DEFAULT '';"))
            if "image" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN image VARCHAR DEFAULT '';"))
            if "phone" not in u_cols:
                _c.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR DEFAULT '';"))

            sc_cols = [row[1] for row in _c.execute(text("PRAGMA table_info(schools)")).fetchall()]
            if "logo" not in sc_cols:
                _c.execute(text("ALTER TABLE schools ADD COLUMN logo VARCHAR DEFAULT '';"))
            if "poster_url" not in sc_cols:
                _c.execute(text("ALTER TABLE schools ADD COLUMN poster_url VARCHAR DEFAULT '';"))
            if "services_json" not in sc_cols:
                _c.execute(text("ALTER TABLE schools ADD COLUMN services_json TEXT DEFAULT '[]';"))
            if "certificate_json" not in sc_cols:
                _c.execute(text("ALTER TABLE schools ADD COLUMN certificate_json TEXT DEFAULT '{}';"))

            s_cols = [row[1] for row in _c.execute(text("PRAGMA table_info(sessions)")).fetchall()]
            if "attendance" not in s_cols:
                _c.execute(text("ALTER TABLE sessions ADD COLUMN attendance VARCHAR DEFAULT '';"))
            if "instructor_ids" not in s_cols:
                _c.execute(text("ALTER TABLE sessions ADD COLUMN instructor_ids VARCHAR DEFAULT '[]';"))
            if "group_name" not in s_cols:
                _c.execute(text("ALTER TABLE sessions ADD COLUMN group_name VARCHAR DEFAULT '';"))
            if "student_name" not in s_cols:
                _c.execute(text("ALTER TABLE sessions ADD COLUMN student_name VARCHAR DEFAULT '';"))
            if "guest_name" not in s_cols:
                _c.execute(text("ALTER TABLE sessions ADD COLUMN guest_name VARCHAR DEFAULT '';"))
            if "image_url" not in s_cols:
                _c.execute(text("ALTER TABLE sessions ADD COLUMN image_url VARCHAR DEFAULT '';"))

            i_cols = [row[1] for row in _c.execute(text("PRAGMA table_info(instructors)")).fetchall()]
            if "is_active" not in i_cols:
                _c.execute(text("ALTER TABLE instructors ADD COLUMN is_active BOOLEAN DEFAULT 1;"))
            if "approval_status" not in i_cols:
                _c.execute(text("ALTER TABLE instructors ADD COLUMN approval_status VARCHAR DEFAULT 'approved';"))
        else:
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS school_name VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS school_id INTEGER;"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by_school BOOLEAN DEFAULT FALSE;"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_head_coach BOOLEAN DEFAULT FALSE;"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS guest_role VARCHAR;"))
            _c.execute(text("ALTER TABLE users ALTER COLUMN guest_role DROP DEFAULT;"))
            _c.execute(text("UPDATE users SET guest_role = NULL WHERE role != 'guest_admin';"))
            _c.execute(text("UPDATE users SET approval_status = 'approved' WHERE role IN ('admin', 'superadmin');"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS deletion_scheduled_at TIMESTAMP;"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_plain VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR DEFAULT 'email';"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS social_id VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS image VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS logo VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS poster_url VARCHAR(500) DEFAULT '';"))
            _c.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS services_json TEXT DEFAULT '[]';"))
            _c.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS certificate_json TEXT DEFAULT '{}';"))
            _c.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;"))
            _c.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS attendance VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS instructor_ids VARCHAR DEFAULT '[]';"))
            _c.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS group_name VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS student_name VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS guest_name VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS image_url VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;"))
            _c.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS is_head_coach BOOLEAN DEFAULT FALSE;"))
            _c.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
            _c.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS intro_video VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS price DOUBLE PRECISION DEFAULT 100.0;"))
            _c.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS languages TEXT DEFAULT '[\"English\"]';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS invite_token VARCHAR;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_details TEXT DEFAULT '[]';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_preference VARCHAR DEFAULT 'WhatsApp Text';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN DEFAULT FALSE;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS swimming_ability VARCHAR DEFAULT 'Swimmer';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS session_time VARCHAR;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS start_date VARCHAR;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS end_date VARCHAR;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS course_duration VARCHAR DEFAULT '3 Days Course';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_count INTEGER DEFAULT 0;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS dob VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS age INTEGER;"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS gender VARCHAR DEFAULT 'Male';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS division VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS stance VARCHAR DEFAULT '';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS surf_stats TEXT DEFAULT '{}';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS performance_logs TEXT DEFAULT '[]';"))
            _c.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS school VARCHAR DEFAULT '';"))
            _c.execute(text("UPDATE users SET is_head_coach = FALSE WHERE role IN ('athlete', 'student', 'user') OR role NOT IN ('coach', 'head_coach');"))
            _c.execute(text("UPDATE sessions SET type = 'Beginner' WHERE LOWER(type) = 'general' OR type IS NULL OR type = '';"))
        _c.commit()
except Exception as _e:
    print(f"Notice: Non-destructive DB check ({_e}).")

# ─── Models ──────────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, index=True, nullable=True)
    password_hash = Column(String, nullable=True)
    password_plain = Column(String, nullable=True)
    name = Column(String, nullable=True)
    role = Column(String, nullable=False)  # "athlete", "coach", "admin", "guest_admin"
    school_name = Column(String, nullable=True)
    school_id = Column(Integer, nullable=True)
    image = Column(String, nullable=True, default="")
    phone = Column(String, nullable=True, default="")
    auth_provider = Column(String, default="email")  # "email", "google", "apple"
    social_id = Column(String, nullable=True)
    approval_status = Column(String, default="approved")
    created_by_school = Column(Boolean, default=False)
    is_head_coach = Column(Boolean, default=False)
    guest_role = Column(String, default=None, nullable=True)
    is_active = Column(Boolean, default=True)
    deletion_scheduled_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


    # Relationships
    student = relationship("Student", back_populates="user_rel", uselist=False)
    instructor = relationship("Instructor", back_populates="user_rel", uselist=False)


class School(Base):
    __tablename__ = "schools"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    owner = Column(String)
    email = Column(String)
    phone = Column(String)
    country = Column(String)
    city = Column(String)
    instructor_count = Column(String)
    website = Column(String)
    logo = Column(String, nullable=True, default="")
    poster_url = Column(String(500), nullable=True, default="")
    services_json = Column(Text, nullable=True, default="[]")
    certificate_json = Column(Text, nullable=True, default="{}")
    payment_config_json = Column(Text, nullable=True, default="{}")
    booking_page_json = Column(Text, nullable=True, default="{}")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Instructor(Base):
    __tablename__ = "instructors"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    name = Column(String, nullable=False)
    email = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    dob = Column(String, nullable=True)
    age = Column(Integer)
    gender = Column(String)
    fitness_level = Column(String)
    experience = Column(String)
    certifications = Column(Text)   # JSON array stored as string
    image = Column(String)
    
    # Coach Profile additions
    bio = Column(Text, nullable=True)
    specializations = Column(Text, nullable=True) # JSON list
    rates = Column(String, nullable=True)
    location = Column(String, nullable=True)
    reviews = Column(Text, nullable=True) # JSON list of reviews
    languages = Column(Text, default="[\"English\"]")
    intro_video = Column(String, default="")
    price = Column(Float, default=100.00)
    school = Column(String, default="Individual / Freelance Coach", nullable=True)
    is_head_coach = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    approval_status = Column(String, default="approved")
    unique_code = Column(String(32), unique=True, nullable=True, index=True)

    user_rel = relationship("User", back_populates="instructor")
    students = relationship("Student", back_populates="instructor_rel")
    sessions = relationship("SurfSession", back_populates="instructor_rel")
    leaves = relationship("InstructorLeave", back_populates="instructor_rel", cascade="all, delete-orphan")


class Student(Base):
    __tablename__ = "students"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    name = Column(String, nullable=False)
    email = Column(String)
    level = Column(String)
    instructor_id = Column(Integer, ForeignKey("instructors.id"))
    image = Column(String)
    last_active = Column(String)
    
    # Athlete Profile additions
    bio = Column(Text, nullable=True)
    dob = Column(String, default="")  # Date of birth (YYYY-MM-DD)
    age = Column(Integer, nullable=True) # Dynamically calculated from dob or stored
    gender = Column(String, default="Male", nullable=True)
    division = Column(String, nullable=True)
    stance = Column(String, nullable=True) # "regular" / "goofy"
    surf_stats = Column(Text, nullable=True) # JSON
    performance_logs = Column(Text, nullable=True) # JSON

    # Aquatic Indica Surf School Registration Fields
    whatsapp_number = Column(String, nullable=True)
    guests_count = Column(Integer, default=0)
    course_duration = Column(String, default="3 Days Course")
    start_date = Column(String, nullable=True)
    end_date = Column(String, nullable=True)
    session_time = Column(String, nullable=True, default=None)
    swimming_ability = Column(String, default="Swimmer", nullable=True) # "Swimmer" / "Non-Swimmer"
    reminder_preference = Column(String, default="WhatsApp Text") # "WhatsApp Text", "Phone Call", "Notice Board"
    reminder_sent = Column(Boolean, default=False)
    guests_details = Column(Text, nullable=True) # JSON list of accompanying guest profiles
    invite_token = Column(String, nullable=True, unique=True) # Shareable registration token
    first_login_mail_sent = Column(Boolean, default=False)
    school = Column(String, default="", nullable=True)
    approval_status = Column(String, default="approved")
    unique_code = Column(String(32), unique=True, nullable=True, index=True)

    user_rel = relationship("User", back_populates="student")
    instructor_rel = relationship("Instructor", back_populates="students")
    sessions = relationship("SurfSession", back_populates="student_rel", cascade="all, delete-orphan")
    badges = relationship("Badge", back_populates="student_rel")

    nutrition_logs = relationship("NutritionLog", back_populates="student_rel")
    sc_logs = relationship("SCLog", back_populates="student_rel")
    technical_logs = relationship("TechnicalLog", back_populates="student_rel")
    mental_logs = relationship("MentalLog", back_populates="student_rel")
    mock_heats = relationship("MockHeat", back_populates="student_rel", cascade="all, delete-orphan")
    attendance_records = relationship("AttendanceRecord", back_populates="student_rel", cascade="all, delete-orphan")


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    date = Column(String, nullable=False) # YYYY-MM-DD
    present_status = Column(String, default="Present") # Present / Absent / Excused
    guests_present = Column(Integer, default=0)
    day_number = Column(Integer, default=1)
    remaining_days = Column(Integer, default=0)
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    student_rel = relationship("Student", back_populates="attendance_records")


class SurfSession(Base):
    __tablename__ = "sessions"
    id = Column(Integer, primary_key=True, index=True)
    date = Column(String)
    time = Column(String)
    duration_mins = Column(Integer, default=60)
    student_id = Column(Integer, ForeignKey("students.id"))
    instructor_id = Column(Integer, ForeignKey("instructors.id"))
    location = Column(String)
    condition = Column(String)   # Easy / Moderate / Hard
    type = Column(String)        # Beginner / Intermediate / Advanced / Master
    status = Column(String)      # Upcoming / IN PROGRESS / Completed
    notes = Column(Text)
    video_url = Column(String, default="")
    image_url = Column(String, default="")
    group_name = Column(String, nullable=True, default="")  # e.g. "Group A (Beginner)"
    student_name = Column(String, nullable=True, default="")
    guest_name = Column(String, nullable=True, default="")
    attendance = Column(String, default="", nullable=True) # "Present" / "Absent" / ""
    instructor_ids = Column(String, default="[]", nullable=True)
    student_rel = relationship("Student", back_populates="sessions")
    instructor_rel = relationship("Instructor", back_populates="sessions")


class ActivityLog(Base):
    __tablename__ = "activity_log"
    id = Column(Integer, primary_key=True, index=True)
    text = Column(String)
    type = Column(String)   # badge / session / group
    school = Column(String, nullable=True, default="", index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Badge(Base):
    __tablename__ = "badges"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"))
    badge_level = Column(String)   # WHITE / YELLOW / GREEN / BLUE / RED
    earned_at = Column(DateTime, default=datetime.utcnow)
    student_rel = relationship("Student", back_populates="badges")


# Float imported at top

class NutritionLog(Base):
    __tablename__ = "nutrition_logs"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    date = Column(String, nullable=False)
    calories = Column(Integer, default=0)
    hydration_liters = Column(Float, default=0.0)
    protein_g = Column(Integer, default=0)
    carbs_g = Column(Integer, default=0)
    fats_g = Column(Integer, default=0)
    meal_timing = Column(String, default="")

    student_rel = relationship("Student", back_populates="nutrition_logs")


class SCLog(Base):
    __tablename__ = "sc_logs"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    date = Column(String, nullable=False)
    workout_details = Column(Text, default="")
    mobility_notes = Column(Text, default="")
    sleep_score = Column(Integer, default=0)
    recovery_score = Column(Integer, default=0)
    injury_notes = Column(Text, default="")

    student_rel = relationship("Student", back_populates="sc_logs")


class TechnicalLog(Base):
    __tablename__ = "technical_logs"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    date = Column(String, nullable=False)
    session_notes = Column(Text, default="")
    wave_count = Column(Integer, default=0)
    board_setup = Column(String, default="")
    wave_type = Column(String, default="")
    video_url = Column(String, default="")

    student_rel = relationship("Student", back_populates="technical_logs")


class MentalLog(Base):
    __tablename__ = "mental_logs"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    date = Column(String, nullable=False)
    pre_heat_anxiety = Column(Integer, default=0) # 1-10
    focus_level = Column(Integer, default=0) # 1-10
    reflection_notes = Column(Text, default="")

    student_rel = relationship("Student", back_populates="mental_logs")


class MockHeat(Base):
    __tablename__ = "mock_heats"
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    coach_id = Column(Integer, ForeignKey("instructors.id"), nullable=False)
    date = Column(String, nullable=False)
    duration_mins = Column(Integer, default=20)
    status = Column(String, default="Running")  # "Running", "Completed"
    strategy_focus = Column(Text, default="")
    strategy_execution = Column(Text, default="")
    heat_total = Column(Float, default=0.0)
    priority_status = Column(String, default="Athlete")  # "Athlete", "Opponent"
    wave_progression = Column(Text, default="[]")  # JSON log of events
    tactical_strengths = Column(Text, default="[]")  # JSON list of strings
    tactical_weaknesses = Column(Text, default="[]")  # JSON list of strings

    student_rel = relationship("Student", back_populates="mock_heats")
    waves = relationship("MockHeatWave", back_populates="heat_rel", cascade="all, delete-orphan")


class MockHeatWave(Base):
    __tablename__ = "mock_heat_waves"
    id = Column(Integer, primary_key=True, index=True)
    mock_heat_id = Column(Integer, ForeignKey("mock_heats.id"), nullable=False)
    wave_number = Column(Integer, nullable=False)
    score = Column(Float, nullable=False)
    notes = Column(Text, default="")
    timestamp = Column(String, default="")  # e.g., "12:35 remaining"

    heat_rel = relationship("MockHeat", back_populates="waves")


class SchoolInviteLink(Base):
    __tablename__ = "school_invite_links"
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True)
    school = Column(String, nullable=False, index=True)
    nickname = Column(String(150), default="", nullable=True)
    max_count = Column(Integer, default=1)
    used_count = Column(Integer, default=0)
    course_duration = Column(String, default="3 Days Course")
    start_date = Column(String, nullable=True)
    session_time = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    is_active = Column(Boolean, default=True)


class Surfer(Base):
    __tablename__ = "surfers"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)


class Event(Base):
    __tablename__ = "events"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    location = Column(String)
    start_date = Column(String)
    status = Column(String)


class Heat(Base):
    __tablename__ = "heats"
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"))
    round = Column(String)
    heat_number = Column(Integer)
    status = Column(String)


class HeatSurfer(Base):
    __tablename__ = "heat_surfers"
    id = Column(Integer, primary_key=True, index=True)
    heat_id = Column(Integer, ForeignKey("heats.id"))
    surfer_id = Column(Integer, ForeignKey("surfers.id"))
    rank = Column(Integer)
    seed = Column(Integer)


class Score(Base):
    __tablename__ = "scores"
    id = Column(Integer, primary_key=True, index=True)
    heat_id = Column(Integer, ForeignKey("heats.id"))
    surfer_id = Column(Integer, ForeignKey("surfers.id"))
    score = Column(Float)


class MarketplaceItem(Base):
    __tablename__ = "marketplace_items"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    category = Column(String)  # Board, Fins, Wetsuit, Coaching
    description = Column(Text, default="")
    status = Column(String, default="Active")  # Active, Sold


class UserReport(Base):
    __tablename__ = "user_reports"
    id = Column(Integer, primary_key=True, index=True)
    reporter = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    reason = Column(String)
    status = Column(String, default="Pending")  # Pending, Resolved, Dismissed


class AIUsage(Base):
    __tablename__ = "ai_usage"
    id = Column(Integer, primary_key=True, index=True)
    api_endpoint = Column(String, nullable=False)
    tokens_used = Column(Integer, default=0)
    latency_ms = Column(Integer, default=0)
    timestamp = Column(String, default="")  # string formatted date


class IntegrationKey(Base):
    __tablename__ = "integration_keys"
    id = Column(Integer, primary_key=True, index=True)
    app_name = Column(String, nullable=False)
    client_id = Column(String, nullable=False)
    api_key = Column(String, nullable=False)
    webhook_url = Column(String, default="")
    status = Column(String, default="Active")  # Active, Inactive


class OtpToken(Base):
    __tablename__ = "otp_tokens"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, index=True, nullable=False)
    otp = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Integer, default=0) # 0 = unused, 1 = used


class InstructorLeave(Base):
    __tablename__ = "instructor_leaves"
    id = Column(Integer, primary_key=True, index=True)
    instructor_id = Column(Integer, ForeignKey("instructors.id"), nullable=False)
    school = Column(String, default="", nullable=True)
    leave_type = Column(String, default="Casual Leave")  # Casual Leave, Sick Leave, Vacation, Personal, Emergency
    start_date = Column(String, nullable=False)  # YYYY-MM-DD
    end_date = Column(String, nullable=False)    # YYYY-MM-DD
    total_days = Column(Integer, default=1)
    reason = Column(Text, default="")
    status = Column(String, default="Pending")    # Pending, Approved, Rejected
    admin_notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    instructor_rel = relationship("Instructor", back_populates="leaves")


class SchoolSlotConfig(Base):
    __tablename__ = "school_slot_configs"
    id = Column(Integer, primary_key=True, index=True)
    school_id = Column(Integer, nullable=True, index=True)
    school_name = Column(String, nullable=True, index=True)
    slot_date = Column(String(20), nullable=True, index=True, default=None)  # None = Master Default; 'YYYY-MM-DD' = Custom Date Override
    slots_json = Column(Text, nullable=False, default="[]")
    settings_json = Column(Text, nullable=True, default="{}")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class SessionDraft(Base):
    __tablename__ = "session_drafts"
    id = Column(Integer, primary_key=True, index=True)
    school_id = Column(Integer, nullable=True, index=True)
    school_name = Column(String, nullable=True, index=True)
    session_date = Column(String(20), nullable=False, index=True)  # 'YYYY-MM-DD'
    draft_data = Column(Text, nullable=False, default="{}")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class PublicBooking(Base):
    __tablename__ = "public_bookings"
    id = Column(Integer, primary_key=True, index=True)
    booking_ref = Column(String(40), unique=True, index=True, nullable=False)
    school_id = Column(Integer, nullable=True, index=True)
    school_name = Column(String(150), nullable=True, index=True)
    student_id = Column(Integer, nullable=True, index=True)
    service_type = Column(String(50), nullable=False, default="Session")
    service_name = Column(String(150), nullable=False, default="")
    date_str = Column(String(20), nullable=False, default="")
    time_str = Column(String(50), nullable=False, default="")
    duration_mins = Column(Integer, nullable=True, default=120)
    people = Column(Integer, nullable=False, default=1)
    amount = Column(Float, nullable=False, default=0.0)
    currency = Column(String(10), nullable=False, default="INR")
    payment_method = Column(String(40), nullable=False, default="razorpay")
    payment_status = Column(String(30), nullable=False, default="pending")
    status = Column(String(30), nullable=False, default="pending")
    checked_in = Column(Boolean, default=False)
    razorpay_order_id = Column(String(100), nullable=True, index=True)
    razorpay_payment_id = Column(String(100), nullable=True)
    razorpay_signature = Column(String(200), nullable=True)
    instamojo_request_id = Column(String(100), nullable=True, index=True)
    instamojo_payment_id = Column(String(100), nullable=True)
    upi_utr = Column(String(120), nullable=True)
    upi_proof_url = Column(Text, nullable=True)
    customer_name = Column(String(150), nullable=False, default="")
    customer_email = Column(String(150), nullable=False, default="")
    customer_phone = Column(String(50), nullable=False, default="")
    participants_json = Column(Text, nullable=True, default="[]")
    emergency_contact = Column(String(200), nullable=True, default="")
    notes = Column(Text, nullable=True, default="")
    refund_amount = Column(Float, nullable=True, default=0.0)
    refund_status = Column(String(50), nullable=True, default="")
    activity_json = Column(Text, nullable=True, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


# ─── Create tables ────────────────────────────────────────────────────────────
Base.metadata.create_all(bind=engine)

# Alter table for new coach marketplace columns and backfill seeding
db_migrate = SessionLocal()
try:
    from sqlalchemy import text
    # Postgres ADD COLUMN IF NOT EXISTS / SQLite handle fallback
    try:
        db_migrate.execute(text("""
            CREATE TABLE IF NOT EXISTS school_slot_configs (
                id SERIAL PRIMARY KEY,
                school_id INTEGER,
                school_name VARCHAR(255),
                slot_date VARCHAR(20) DEFAULT NULL,
                slots_json TEXT NOT NULL DEFAULT '[]',
                settings_json TEXT DEFAULT '{}',
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """))
        db_migrate.commit()
    except Exception:
        db_migrate.rollback()

    try:
        db_migrate.execute(text("""
            CREATE TABLE IF NOT EXISTS session_drafts (
                id SERIAL PRIMARY KEY,
                school_id INTEGER,
                school_name VARCHAR(255),
                session_date VARCHAR(20) NOT NULL,
                draft_data TEXT NOT NULL DEFAULT '{}',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """))
        db_migrate.commit()
    except Exception:
        db_migrate.rollback()

    try:
        db_migrate.execute(text("ALTER TABLE school_slot_configs ADD COLUMN IF NOT EXISTS slot_date VARCHAR(20) DEFAULT NULL"))
        db_migrate.commit()
    except Exception:
        db_migrate.rollback()

    try:
        db_migrate.execute(text("ALTER TABLE school_slot_configs ADD COLUMN slot_date VARCHAR(20) DEFAULT NULL"))
        db_migrate.commit()
    except Exception:
        db_migrate.rollback()

    try:
        db_migrate.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS languages TEXT DEFAULT '[\"English\"]'"))
        db_migrate.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS intro_video VARCHAR(255) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS price DOUBLE PRECISION DEFAULT 100.00"))
        db_migrate.execute(text("ALTER TABLE instructors ADD COLUMN IF NOT EXISTS phone VARCHAR(50) DEFAULT ''"))
        
        # Student Registration fields migration
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS gender VARCHAR(50) DEFAULT 'Male'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS age INTEGER DEFAULT 20"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS dob VARCHAR(50) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS division VARCHAR(50) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS stance VARCHAR(50) DEFAULT 'regular'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS surf_stats TEXT DEFAULT '{}'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS performance_logs TEXT DEFAULT '[]'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(50) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_count INTEGER DEFAULT 0"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS course_duration VARCHAR(100) DEFAULT '3 Days Course'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS start_date VARCHAR(50) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS end_date VARCHAR(50) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS session_time VARCHAR(50) DEFAULT 'Morning 6:00 AM'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_preference VARCHAR(50) DEFAULT 'WhatsApp Text'"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN DEFAULT FALSE"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_details TEXT DEFAULT '[]'"))
        try:
            db_migrate.execute(text("UPDATE students SET guests_count = 0 WHERE (guests_details IS NULL OR guests_details = '[]' OR guests_details = '') AND (guests_count = 1 OR guests_count IS NULL)"))
        except Exception:
            pass
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS invite_token VARCHAR(128) DEFAULT NULL"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS first_login_mail_sent BOOLEAN DEFAULT FALSE"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS school VARCHAR(150) DEFAULT ''"))
        db_migrate.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'approved'"))
        db_migrate.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'approved'"))
        db_migrate.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by_school BOOLEAN DEFAULT false"))
        db_migrate.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(50) DEFAULT 'email'"))
        db_migrate.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS social_id VARCHAR(255)"))
        db_migrate.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_plain VARCHAR(255)"))
        db_migrate.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE"))
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS poster_url VARCHAR(500) DEFAULT ''"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS services_json TEXT DEFAULT '[]'"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN poster_url VARCHAR(500) DEFAULT ''"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN services_json TEXT DEFAULT '[]'"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS payment_config_json TEXT DEFAULT '{}'"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN payment_config_json TEXT DEFAULT '{}'"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS booking_page_json TEXT DEFAULT '{}'"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        try:
            db_migrate.execute(text("ALTER TABLE schools ADD COLUMN booking_page_json TEXT DEFAULT '{}'"))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        for col_sql in [
            "ALTER TABLE public_bookings ADD COLUMN IF NOT EXISTS upi_utr VARCHAR(120) DEFAULT ''",
            "ALTER TABLE public_bookings ADD COLUMN IF NOT EXISTS upi_proof_url TEXT DEFAULT ''",
            "ALTER TABLE public_bookings ADD COLUMN upi_utr VARCHAR(120) DEFAULT ''",
            "ALTER TABLE public_bookings ADD COLUMN upi_proof_url TEXT DEFAULT ''",
            "ALTER TABLE public_bookings ADD COLUMN IF NOT EXISTS instamojo_request_id VARCHAR(100)",
            "ALTER TABLE public_bookings ADD COLUMN IF NOT EXISTS instamojo_payment_id VARCHAR(100)",
            "ALTER TABLE public_bookings ADD COLUMN instamojo_request_id VARCHAR(100)",
            "ALTER TABLE public_bookings ADD COLUMN instamojo_payment_id VARCHAR(100)",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS unique_code VARCHAR(32)",
            "ALTER TABLE instructors ADD COLUMN unique_code VARCHAR(32)",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS unique_code VARCHAR(32)",
            "ALTER TABLE students ADD COLUMN unique_code VARCHAR(32)",
        ]:
            try:
                db_migrate.execute(text(col_sql))
                db_migrate.commit()
            except Exception:
                db_migrate.rollback()
        try:
            db_migrate.execute(text("UPDATE users SET is_active = TRUE WHERE is_active IS NULL"))
            db_migrate.execute(text("UPDATE schools SET is_active = TRUE WHERE is_active IS NULL"))
        except Exception:
            pass
        # Backfill unique_code for all existing instructors & students
        try:
            import secrets as _sec
            _code_chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
            for tbl, pfx in [("instructors", "INS"), ("students", "STU")]:
                missing_rows = db_migrate.execute(text(f"SELECT id FROM {tbl} WHERE unique_code IS NULL OR unique_code = ''")).fetchall()
                for (rid,) in missing_rows:
                    for _ in range(12):
                        candidate = f"{pfx}-" + "".join(_sec.choice(_code_chars) for _ in range(6))
                        exists = db_migrate.execute(text(f"SELECT 1 FROM {tbl} WHERE unique_code = :c"), {"c": candidate}).first()
                        if not exists:
                            db_migrate.execute(text(f"UPDATE {tbl} SET unique_code = :c WHERE id = :rid"), {"c": candidate, "rid": rid})
                            break
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()
        db_migrate.execute(text("ALTER TABLE activity_log ADD COLUMN IF NOT EXISTS school VARCHAR(150) DEFAULT ''"))
        try:
            db_migrate.execute(text("""
                UPDATE activity_log
                SET school = s.school
                FROM students s
                WHERE (activity_log.text LIKE s.name || ' %' OR activity_log.text LIKE '% with ' || s.name || '%')
                  AND s.school IS NOT NULL AND s.school != ''
            """))
            db_migrate.execute(text("""
                UPDATE activity_log
                SET school = i.school
                FROM instructors i
                WHERE (activity_log.text LIKE '%' || i.name || '%' OR activity_log.text LIKE 'New instructor ' || i.name || '%')
                  AND i.school IS NOT NULL AND i.school != ''
                  AND (activity_log.school IS NULL OR activity_log.school = '')
            """))
            db_migrate.execute(text("""
                UPDATE activity_log
                SET school = sch.name
                FROM schools sch
                WHERE activity_log.text LIKE '%' || sch.owner || '%'
                  AND activity_log.text LIKE 'School Admin account created%'
            """))
        except Exception:
            pass
        db_migrate.execute(text("""
            CREATE TABLE IF NOT EXISTS attendance_records (
                id SERIAL PRIMARY KEY,
                student_id INTEGER REFERENCES students(id),
                date VARCHAR(20) NOT NULL,
                present_status VARCHAR(20) DEFAULT 'Present',
                guests_present INTEGER DEFAULT 0,
                day_number INTEGER DEFAULT 1,
                remaining_days INTEGER DEFAULT 0,
                notes TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """))
        db_migrate.execute(text("""
            CREATE TABLE IF NOT EXISTS otp_tokens (
                id SERIAL PRIMARY KEY,
                email VARCHAR(255) NOT NULL,
                otp VARCHAR(20) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                expires_at TIMESTAMP NOT NULL,
                used INTEGER DEFAULT 0
            )
        """))
        try:
            db_migrate.execute(text("ALTER TABLE otp_tokens ALTER COLUMN used TYPE INTEGER USING (used::integer)"))
        except Exception:
            pass
        # sessions.group_name migration
        try:
            db_migrate.execute(text("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS group_name VARCHAR(200) DEFAULT ''"))
        except Exception:
            pass
        try:
            db_migrate.execute(text("ALTER TABLE school_invite_links ADD COLUMN IF NOT EXISTS course_duration VARCHAR(100) DEFAULT '3 Days Course'"))
        except Exception:
            pass
        try:
            db_migrate.execute(text("ALTER TABLE school_invite_links ADD COLUMN IF NOT EXISTS start_date VARCHAR(50) DEFAULT NULL"))
        except Exception:
            pass
        try:
            db_migrate.execute(text("ALTER TABLE school_invite_links ADD COLUMN IF NOT EXISTS nickname VARCHAR(150) DEFAULT ''"))
        except Exception:
            pass
        try:
            db_migrate.execute(text("ALTER TABLE school_invite_links ADD COLUMN IF NOT EXISTS session_time VARCHAR(100) DEFAULT NULL"))
        except Exception:
            pass
        db_migrate.execute(text("""
            CREATE TABLE IF NOT EXISTS instructor_leaves (
                id SERIAL PRIMARY KEY,
                instructor_id INTEGER REFERENCES instructors(id) ON DELETE CASCADE,
                school VARCHAR(150) DEFAULT '',
                leave_type VARCHAR(100) DEFAULT 'Casual Leave',
                start_date VARCHAR(50) NOT NULL,
                end_date VARCHAR(50) NOT NULL,
                total_days INTEGER DEFAULT 1,
                reason TEXT DEFAULT '',
                status VARCHAR(50) DEFAULT 'Pending',
                admin_notes TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """))
        db_migrate.commit()
    except Exception:
        db_migrate.rollback()
        try:
            sqlite_alters = [
                "ALTER TABLE instructors ADD COLUMN languages TEXT DEFAULT '[\"English\"]'",
                "ALTER TABLE instructors ADD COLUMN intro_video VARCHAR(255) DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN price DOUBLE PRECISION DEFAULT 100.00",
                "ALTER TABLE instructors ADD COLUMN phone VARCHAR(50) DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN email VARCHAR DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN dob VARCHAR DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN bio TEXT DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN specializations TEXT DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN rates VARCHAR DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN location VARCHAR DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN rating FLOAT DEFAULT 5.0",
                "ALTER TABLE instructors ADD COLUMN image VARCHAR DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN reviews TEXT DEFAULT ''",
                "ALTER TABLE instructors ADD COLUMN school VARCHAR DEFAULT 'Individual / Freelance Coach'",
                "ALTER TABLE students ADD COLUMN gender VARCHAR(50) DEFAULT 'Male'",
                "ALTER TABLE students ADD COLUMN age INTEGER DEFAULT 20",
                "ALTER TABLE students ADD COLUMN bio TEXT DEFAULT ''",
                "ALTER TABLE students ADD COLUMN dob VARCHAR(50) DEFAULT ''",
                "ALTER TABLE students ADD COLUMN division VARCHAR(50) DEFAULT ''",
                "ALTER TABLE students ADD COLUMN stance VARCHAR(50) DEFAULT 'regular'",
                "ALTER TABLE students ADD COLUMN surf_stats TEXT DEFAULT '{}'",
                "ALTER TABLE students ADD COLUMN performance_logs TEXT DEFAULT '[]'",
                "ALTER TABLE students ADD COLUMN whatsapp_number VARCHAR(50) DEFAULT ''",
                "ALTER TABLE students ADD COLUMN guests_count INTEGER DEFAULT 1",
                "ALTER TABLE students ADD COLUMN course_duration VARCHAR(100) DEFAULT '3 Days Course'",
                "ALTER TABLE students ADD COLUMN start_date VARCHAR(50) DEFAULT ''",
                "ALTER TABLE students ADD COLUMN end_date VARCHAR(50) DEFAULT ''",
                "ALTER TABLE students ADD COLUMN session_time VARCHAR(50) DEFAULT '08:30 AM'",
                "ALTER TABLE students ADD COLUMN swimming_ability VARCHAR(50) DEFAULT 'Swimmer'",
                "ALTER TABLE students ADD COLUMN reminder_preference VARCHAR(50) DEFAULT 'WhatsApp Text'",
                "ALTER TABLE students ADD COLUMN reminder_sent BOOLEAN DEFAULT FALSE",
                "ALTER TABLE students ADD COLUMN guests_details TEXT DEFAULT '[]'",
                "ALTER TABLE students ADD COLUMN invite_token VARCHAR(128) DEFAULT NULL",
                "ALTER TABLE students ADD COLUMN school VARCHAR(150) DEFAULT ''",
                "ALTER TABLE students ADD COLUMN approval_status VARCHAR(50) DEFAULT 'approved'",
                "ALTER TABLE users ADD COLUMN approval_status VARCHAR(50) DEFAULT 'approved'",
                "ALTER TABLE users ADD COLUMN name VARCHAR DEFAULT ''",
                "ALTER TABLE users ADD COLUMN created_by_school BOOLEAN DEFAULT false",
                "ALTER TABLE users ADD COLUMN auth_provider VARCHAR(50) DEFAULT 'email'",
                "ALTER TABLE users ADD COLUMN password_plain VARCHAR(255) DEFAULT NULL",
                "ALTER TABLE users ADD COLUMN social_id VARCHAR(255) DEFAULT NULL",
                "ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT 1",
                "ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
                "ALTER TABLE sessions ADD COLUMN group_name VARCHAR(200) DEFAULT ''",
                "ALTER TABLE sessions ADD COLUMN image_url VARCHAR DEFAULT ''",
                "ALTER TABLE sessions ADD COLUMN video_url VARCHAR DEFAULT ''",
                "ALTER TABLE sessions ADD COLUMN student_name VARCHAR(200) DEFAULT ''",
                "ALTER TABLE sessions ADD COLUMN guest_name VARCHAR(200) DEFAULT ''",
                "ALTER TABLE activity_log ADD COLUMN school VARCHAR(150) DEFAULT 'Aquatic Indica Surf School'",
                "ALTER TABLE school_invite_links ADD COLUMN course_duration VARCHAR(100) DEFAULT '3 Days Course'",
                "ALTER TABLE school_invite_links ADD COLUMN start_date VARCHAR(50) DEFAULT NULL",
                "ALTER TABLE school_invite_links ADD COLUMN nickname VARCHAR(150) DEFAULT ''"
            ]
            for cmd in sqlite_alters:
                try:
                    db_migrate.execute(text(cmd))
                    db_migrate.commit()
                except Exception:
                    db_migrate.rollback()

            db_migrate.execute(text("""
                CREATE TABLE IF NOT EXISTS attendance_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id INTEGER NOT NULL,
                    date TEXT NOT NULL,
                    present_status TEXT DEFAULT 'Present',
                    guests_present INTEGER DEFAULT 0,
                    day_number INTEGER DEFAULT 1,
                    remaining_days INTEGER DEFAULT 0,
                    notes TEXT DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (student_id) REFERENCES students(id)
                )
            """))
            db_migrate.execute(text("""
                CREATE TABLE IF NOT EXISTS otp_tokens (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL,
                    otp TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    expires_at TIMESTAMP NOT NULL,
                    used BOOLEAN DEFAULT 0
                )
            """))
            db_migrate.execute(text("""
                CREATE TABLE IF NOT EXISTS instructor_leaves (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    instructor_id INTEGER NOT NULL,
                    school TEXT DEFAULT '',
                    leave_type TEXT DEFAULT 'Casual Leave',
                    start_date TEXT NOT NULL,
                    end_date TEXT NOT NULL,
                    total_days INTEGER DEFAULT 1,
                    reason TEXT DEFAULT '',
                    status TEXT DEFAULT 'Pending',
                    admin_notes TEXT DEFAULT '',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (instructor_id) REFERENCES instructors(id) ON DELETE CASCADE
                )
            """))
            db_migrate.commit()
        except Exception:
            db_migrate.rollback()

    # Backfill default values for existing instructors
    db_migrate.execute(text("UPDATE instructors SET languages = '[\"English\"]' WHERE languages IS NULL"))
    db_migrate.execute(text("UPDATE instructors SET intro_video = 'https://www.w3schools.com/html/mov_bbb.mp4' WHERE intro_video IS NULL OR intro_video = ''"))
    db_migrate.execute(text("UPDATE instructors SET price = 150.00 WHERE id = 1 AND (price IS NULL OR price = 100.00)"))
    db_migrate.execute(text("UPDATE instructors SET price = 200.00 WHERE id = 2 AND (price IS NULL OR price = 100.00)"))
    db_migrate.execute(text("UPDATE instructors SET price = 120.00 WHERE id = 3 AND (price IS NULL OR price = 100.00)"))
    db_migrate.execute(text("UPDATE instructors SET price = 180.00 WHERE id = 4 AND (price IS NULL OR price = 100.00)"))
    db_migrate.execute(text("UPDATE instructors SET price = 80.00 WHERE id = 5 AND (price IS NULL OR price = 100.00)"))
    
    # Backfill reviews list with status
    db_migrate.execute(text("""
        UPDATE instructors SET reviews = '[{"id": 1, "student_id": 3, "student_name": "Emma Watson", "rating": 5, "comment": "Kai is an incredible coach! He breaks down paddling technique so clearly.", "status": "Approved", "date": "10 Aug 2026"}]' 
        WHERE id = 1 AND (reviews IS NULL OR reviews = '[]' OR reviews = '')
    """))
    db_migrate.execute(text("""
        UPDATE instructors SET reviews = '[{"id": 1, "student_id": 1, "student_name": "Chloe Kim", "rating": 5, "comment": "Bethany helped me build wave confidence in just one session. Truly inspiring!", "status": "Approved", "date": "11 Aug 2026"}]' 
        WHERE id = 2 AND (reviews IS NULL OR reviews = '[]' OR reviews = '')
    """))
    db_migrate.execute(text("""
        UPDATE instructors SET reviews = '[{"id": 1, "student_id": 4, "student_name": "Rick Grimes", "rating": 5, "comment": "Excellent focus on competitive priority strategy. Master class!", "status": "Approved", "date": "12 Aug 2026"}]' 
        WHERE id = 3 AND (reviews IS NULL OR reviews = '[]' OR reviews = '')
    """))
    db_migrate.commit()
except Exception as err:
    print(f"Migration error: {err}")
    db_migrate.rollback()
finally:
    db_migrate.close()

# Seed database
db = SessionLocal()
try:
    from sqlalchemy import text
    # Clean database initialization
    surfer_count = db.execute(text("SELECT COUNT(*) FROM surfers")).fetchone()[0]
    if surfer_count == 0:
        db.commit()
    db.commit()

    # Seed Marketplace Items
    market_count = db.execute(text("SELECT COUNT(*) FROM marketplace_items")).fetchone()[0]
    if market_count == 0:
        db.execute(text("""
            INSERT INTO marketplace_items (title, price, category, description, status) VALUES 
            ('6''2 Channel Islands Al Merrick Shortboard', 520.00, 'Board', 'High performance surfboard, minor dings repaired.', 'Active'),
            ('FCS II Neo Glass Eco Thruster Fins', 75.00, 'Fins', 'Eco-friendly thruster fin set. Size Medium.', 'Active'),
            ('Rip Curl Flashbomb 3/2 Chest Zip Wetsuit', 199.00, 'Wetsuit', 'Premium warm wetsuit. Size Large.', 'Active'),
            ('Waimea Bay Coaching Wave Session (1-on-1)', 150.00, 'Coaching', 'Private video analysis coaching session at Waimea.', 'Active')
        """))
        db.commit()

    # Seed User Reports
    report_count = db.execute(text("SELECT COUNT(*) FROM user_reports")).fetchone()[0]
    if report_count == 0:
        db.execute(text("""
            INSERT INTO user_reports (reporter, content, reason, status) VALUES 
            ('Marcus Silva', 'Comment on waimea wave feed: "Buy cheap crypto assets at cryptomoon.info"', 'Spam', 'Pending'),
            ('Chloe Kim', 'Profile picture contains inappropriate background elements.', 'Inappropriate Profile Picture', 'Pending'),
            ('John Miller', 'Spamming wave results page with consecutive duplicates.', 'Duplicate Content', 'Resolved')
        """))
        db.commit()

    # Seed AI Usage Metrics
    ai_count = db.execute(text("SELECT COUNT(*) FROM ai_usage")).fetchone()[0]
    if ai_count == 0:
        db.execute(text("""
            INSERT INTO ai_usage (api_endpoint, tokens_used, latency_ms, timestamp) VALUES 
            ('/api/mock-heats/analyze', 1200, 1150, '2026-08-12 10:35'),
            ('/api/analysis/video', 3200, 3100, '2026-08-12 10:48'),
            ('/api/mock-heats/analyze', 840, 890, '2026-08-12 11:15'),
            ('/api/analysis/video', 2900, 2750, '2026-08-12 11:32'),
            ('/api/dashboard/stats', 450, 480, '2026-08-12 12:05')
        """))
        db.commit()

    # Seed Integration Keys
    keys_count = db.execute(text("SELECT COUNT(*) FROM integration_keys")).fetchone()[0]
    if keys_count == 0:
        app_base = os.getenv("APP_URL", "http://127.0.0.1:8000")
        db.execute(text(f"""
            INSERT INTO integration_keys (app_name, client_id, api_key, webhook_url, status) VALUES 
            ('LiveHeats Integration Hub', 'client_liveheats_8992', 'sk_liveheats_xyz992181abc', '{app_base}/api/mock-heats/webhook', 'Active'),
            ('WSL Scoring Stream Engine', 'client_wsl_stream_7721', 'sk_wsl_scoring_90021_key', '', 'Active'),
            ('Surfline Forecast Widget Plugin', 'client_surfline_0012', 'sk_surfline_widget_88217', 'https://surfline.com/webhooks/forecast', 'Inactive')
        """))
        db.commit()
except Exception as e:
    print(f"Seeding / backfill info: {e}")
    db.rollback()
finally:
    db.close()

# ─── Security Utilities ───────────────────────────────────────────────────────
import hmac
import hashlib
import base64
import json
import time

SECRET_KEY = "supersecretkeyforaisurf"

def calculate_age_from_dob(dob_str: Optional[str]) -> Optional[int]:
    if not dob_str:
        return None
    try:
        for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
            try:
                born = datetime.strptime(str(dob_str).strip(), fmt).date()
                today = date.today()
                return today.year - born.year - ((today.month, today.day) < (born.month, born.day))
            except ValueError:
                pass
    except Exception:
        pass
    return None

def hash_password(password: str) -> str:
    salt = b"aisurfsalt12345"
    pwd_hash = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 100000)
    return pwd_hash.hex()

def verify_password(password: str, hashed: str) -> bool:
    return hmac.compare_digest(hash_password(password), hashed)

def generate_token(payload: dict) -> str:
    payload['exp'] = time.time() + 86400 * 7 # 7 days
    payload_json = json.dumps(payload)
    payload_b64 = base64.urlsafe_b64encode(payload_json.encode()).decode().rstrip("=")
    signature = hmac.new(SECRET_KEY.encode(), payload_b64.encode(), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    return f"{payload_b64}.{sig_b64}"

# ─── AWS SES & Gmail SMTP Mailer (Athnexlive) ─────────────────────────────────
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

SMTP_EMAIL = os.getenv("SMTP_EMAIL", "aquaticxsportsrpn@gmail.com")
SMTP_APP_PASSWORD = os.getenv("SMTP_APP_PASSWORD", "urmpuumqjellqrlq")
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "athnexlive")
SES_REGION = os.getenv("AWS_REGION", "us-east-1")

def get_app_base_url(request: Request = None) -> str:
    """
    Returns the frontend URL for email links and invitations.
    Uses the request's origin / referer header dynamically, or configured env variable.
    """
    if request:
        try:
            origin = request.headers.get("origin")
            if origin:
                return origin.rstrip("/")
            referer = request.headers.get("referer")
            if referer:
                from urllib.parse import urlparse
                p = urlparse(referer)
                if p.scheme and p.netloc:
                    return f"{p.scheme}://{p.netloc}".rstrip("/")
        except Exception:
            pass

    env_url = os.getenv("APP_URL") or os.getenv("FRONTEND_URL")
    if env_url:
        return env_url.rstrip("/")

    return "http://localhost:5173"


def send_smtp_email(to_email: str, subject: str, html_body: str, from_name: Optional[str] = None) -> bool:
    if not to_email:
        return False
    clean_to = to_email.strip()
    sender_label = from_name or SMTP_FROM_NAME
    source = f"{sender_label} <{SMTP_EMAIL}>"
    plain_text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html_body or '')).strip()

    # 1. Primary: High-throughput AWS SES Delivery
    try:
        ses_client = boto3.client("ses", region_name=SES_REGION)
        response = ses_client.send_email(
            Source=source,
            Destination={'ToAddresses': [clean_to]},
            Message={
                'Subject': {'Data': subject, 'Charset': 'UTF-8'},
                'Body': {
                    'Text': {'Data': plain_text, 'Charset': 'UTF-8'},
                    'Html': {'Data': html_body, 'Charset': 'UTF-8'}
                }
            }
        )
        msg_id = response.get('MessageId')
        print(f"[AWS SES] Email successfully delivered to {clean_to} (MessageId: {msg_id})")
        return True
    except Exception as ses_err:
        print(f"[AWS SES] Delivery error to {clean_to}: {ses_err}. Attempting fallback...")

    # 2. Secondary Fallback: Gmail SMTP Relay
    try:
        if SMTP_APP_PASSWORD and SMTP_EMAIL:
            msg = MIMEMultipart('alternative')
            msg['Subject'] = subject
            msg['From'] = source
            msg['To'] = clean_to
            msg.attach(MIMEText(plain_text, 'plain', 'utf-8'))
            msg.attach(MIMEText(html_body, 'html', 'utf-8'))

            with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
                server.login(SMTP_EMAIL, SMTP_APP_PASSWORD)
                server.sendmail(SMTP_EMAIL, clean_to, msg.as_string())
            print(f"[SMTP Fallback] Email delivered to {clean_to} via Gmail SMTP")
            return True
    except Exception as smtp_err:
        print(f"[SMTP Fallback] Delivery error to {clean_to}: {smtp_err}")

    return False

def send_student_welcome_email(
    student_email: str,
    student_name: str,
    student_school: str,
    invite_token: str,
    course_duration: str = "3 Days Course",
    session_time: Optional[str] = None,
    password: Optional[str] = None,
    app_base_url: str = "https://aisurf-one.vercel.app"
) -> bool:
    if not student_email:
        return False
    try:
        clean_email = student_email.strip().lower()
        school_name = student_school or "Surf School"
        portal_link = f"{app_base_url}/student-portal?token={invite_token}" if invite_token else f"{app_base_url}/auth"
        pass_info = f"<li><strong>Temporary Password:</strong> {password.strip()}</li>" if (password and len(password.strip()) >= 6) else ""
        
        student_html = f"""
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; background: #0F172A; color: #F8FAFC; border-radius: 16px; max-width: 540px; margin: auto;">
            <div style="text-align: center; margin-bottom: 20px;">
                <h1 style="color: #00F2FE; margin: 0; font-size: 24px;">🏄 {school_name}</h1>
                <p style="color: #94A3B8; font-size: 13px; margin: 4px 0 0 0;">Student Portal Invitation &amp; Training Access</p>
            </div>
            <div style="background: rgba(255,255,255,0.05); padding: 20px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
                <h3 style="margin-top: 0; color: #F1F5F9;">Aloha {student_name}! 🏄‍♀️</h3>
                <p style="font-size: 14px; line-height: 1.6; color: #CBD5E1;">
                    Welcome to <strong>{school_name}</strong>! Your student account and surf training schedule have been created.
                </p>
                <div style="background: rgba(14, 165, 233, 0.15); border: 1px solid rgba(14, 165, 233, 0.4); padding: 14px; border-radius: 10px; margin: 16px 0;">
                    <p style="margin: 0 0 8px 0; font-weight: 700; color: #38BDF8; font-size: 13px;">📋 Your Student Credentials &amp; Course Details:</p>
                    <ul style="font-size: 13px; color: #F8FAFC; margin: 0; padding-left: 18px; line-height: 1.8;">
                        <li><strong>Registered Email:</strong> {clean_email}</li>
                        {pass_info}
                        <li><strong>Course:</strong> {course_duration or '3 Days Course'}</li>
                        <li><strong>School:</strong> {school_name}</li>
                    </ul>
                </div>
                <p style="font-size: 13px; color: #94A3B8; line-height: 1.5;">
                    Save this email — tap the button below anytime to jump straight into your surf profile, session schedules, coach feedback, and achievements <strong>without entering a password</strong>.
                </p>
            </div>
            <div style="text-align: center; margin: 24px 0 16px 0;">
                <a href="{portal_link}" style="background: linear-gradient(135deg, #00F2FE 0%, #4FACFE 100%); color: #0F172A; text-decoration: none; font-weight: 800; font-size: 15px; padding: 14px 30px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 18px rgba(0,242,254,0.45);">
                    🏄 Open My Profile Directly →
                </a>
            </div>
            <p style="font-size: 11px; color: #64748B; text-align: center; word-break: break-all; margin: 0 0 8px 0;">
                Direct link: <a href="{portal_link}" style="color: #00F2FE;">{portal_link}</a>
            </p>
            <p style="font-size: 11px; color: #64748B; text-align: center; margin-top: 16px;">
                Sent via {school_name} / athnexlive SMTP Server
            </p>
        </div>
        """
        return send_smtp_email(clean_email, f"🏄 Welcome {student_name} — Student Access to {school_name}!", student_html)
    except Exception as e:
        print(f"Failed to send student welcome email to {student_email}: {e}")
        return False

def verify_token(token: str) -> Optional[dict]:
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        payload_b64, sig_b64 = parts
        expected_sig = hmac.new(SECRET_KEY.encode(), payload_b64.encode(), hashlib.sha256).digest()
        expected_sig_b64 = base64.urlsafe_b64encode(expected_sig).decode().rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_sig_b64):
            return None
        rem = len(payload_b64) % 4
        if rem > 0:
            payload_b64 += "=" * (4 - rem)
        payload = json.loads(base64.urlsafe_b64decode(payload_b64).decode())
        if payload.get('exp', 0) < time.time():
            return None
        return payload
    except Exception:
        return None

# ─── Seed Data ────────────────────────────────────────────────────────────────

def seed_database(db: OrmSession, force: bool = False):
    """Production database: Do not inject demo or mock data into database."""
    print("Database ready.")


# Run startup database sequence sync
with SessionLocal() as _db:
    # Auto-patch: Reset PostgreSQL primary key sequences to prevent duplicate key violations on new signups
    if _db.bind.dialect.name == "postgresql":
        from sqlalchemy import text
        try:
            _db.execute(text("SELECT setval('students_id_seq', COALESCE((SELECT MAX(id) FROM students), 1));"))
            _db.execute(text("SELECT setval('instructors_id_seq', COALESCE((SELECT MAX(id) FROM instructors), 1));"))
            _db.execute(text("SELECT setval('schools_id_seq', COALESCE((SELECT MAX(id) FROM schools), 1));"))
            _db.execute(text("SELECT setval('users_id_seq', COALESCE((SELECT MAX(id) FROM users), 1));"))
            _db.execute(text("SELECT setval('sessions_id_seq', COALESCE((SELECT MAX(id) FROM sessions), 1));"))
            _db.commit()
            print("PostgreSQL sequences synchronized successfully.")
        except Exception as e:
            _db.rollback()
            print(f"Failed to synchronize PostgreSQL sequences: {e}")

        # Auto-patch: Ensure missing columns exist in PostgreSQL RDS tables
        for _col_sql in [
            "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS image_url VARCHAR DEFAULT '';",
            "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS video_url VARCHAR DEFAULT '';",
            "ALTER TABLE sessions ADD COLUMN IF NOT EXISTS group_name VARCHAR DEFAULT '';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS invite_token VARCHAR;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_count INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS course_duration VARCHAR DEFAULT '3 Days Course';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS start_date VARCHAR;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS end_date VARCHAR;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS session_time VARCHAR DEFAULT '08:30 AM';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_preference VARCHAR DEFAULT 'WhatsApp Text';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN DEFAULT FALSE;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS guests_details TEXT;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS school VARCHAR DEFAULT '';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS dob VARCHAR DEFAULT '';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS division VARCHAR;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS stance VARCHAR;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS surf_stats TEXT;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS performance_logs TEXT;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS bio TEXT;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS specializations TEXT;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS rates VARCHAR;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS location VARCHAR;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS reviews TEXT;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS languages TEXT DEFAULT '[\"English\"]';",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS intro_video VARCHAR DEFAULT '';",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS price FLOAT DEFAULT 100.00;",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS school VARCHAR DEFAULT 'Individual / Freelance Coach';",
            "ALTER TABLE instructors ADD COLUMN IF NOT EXISTS dob VARCHAR;",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR DEFAULT 'approved';",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by_school BOOLEAN DEFAULT FALSE;",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR DEFAULT 'email';",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS social_id VARCHAR;",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS password_plain VARCHAR;"
        ]:
            try:
                _db.execute(text(_col_sql))
            except Exception:
                pass
        _db.commit()

    # Auto-patch: Update legacy links to the user's local uploaded MP4 video file
    youtube_to_mp4 = {
        "https://www.youtube.com/watch?v=demo1": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://www.youtube.com/watch?v=demo2": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://www.youtube.com/watch?v=demo3": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://assets.mixkit.co/videos/preview/mixkit-surfing-under-a-wave-in-slow-motion-41851-large.mp4": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://assets.mixkit.co/videos/preview/mixkit-surfer-riding-a-wave-in-the-ocean-34284-large.mp4": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://assets.mixkit.co/videos/preview/mixkit-surfer-riding-a-wave-under-a-sunset-34293-large.mp4": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
        "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4": "http://localhost:8000/uploads/c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d.mp4",
    }
    for old_url, new_url in youtube_to_mp4.items():
        logs_to_update = _db.query(TechnicalLog).filter(TechnicalLog.video_url == old_url).all()
        for log in logs_to_update:
            log.video_url = new_url
    _db.commit()

    # Clear legacy placeholder/dummy video URLs from sessions table
    try:
        from sqlalchemy import text
        _db.execute(text("""
            UPDATE sessions 
            SET video_url = '' 
            WHERE video_url LIKE '%c041fea3-b7ed-40d0-ad1e-2c1e14ee6e4d%' 
               OR video_url LIKE '%watch?v=demo%' 
               OR video_url LIKE '%mixkit%' 
               OR video_url LIKE '%gtv-videos-bucket%'
               OR video_url = 'none' 
               OR video_url = 'null' 
               OR video_url = 'undefined';
        """))
        _db.commit()
    except Exception:
        pass


# ─── FastAPI App ──────────────────────────────────────────────────────────────

app = FastAPI(title="AI Surf API")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def enforce_view_admin_readonly(request: Request, call_next):
    # Only intercept mutating HTTP methods
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        # Allow public authentication / registration / recovery endpoints without blocking
        exempt_paths = (
            "/api/auth/login",
            "/api/auth/sso",
            "/api/auth/signup",
            "/api/auth/send-otp",
            "/api/auth/verify-otp",
            "/api/auth/reset-password",
            "/api/auth/purge-pending-account",
            "/api/superadmin/login",
            "/api/superadmin/reset-password",
            "/api/users/restore-account"
        )
        if not any(request.url.path.startswith(p) for p in exempt_paths):
            auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                token = auth_header.split(" ", 1)[1].strip()
                payload = verify_token(token)
                if payload:
                    is_view_admin = False
                    if payload.get("role") == "guest_admin" and payload.get("guest_role") == "view_admin":
                        is_view_admin = True
                    elif payload.get("role") == "guest_admin":
                        try:
                            with SessionLocal() as db_chk:
                                u_chk = db_chk.query(User).filter(User.id == payload.get("user_id")).first()
                                if u_chk and u_chk.role == "guest_admin" and getattr(u_chk, "guest_role", None) == "view_admin":
                                    is_view_admin = True
                        except Exception:
                            pass

                    if is_view_admin:
                        origin = request.headers.get("origin") or "*"
                        return JSONResponse(
                            status_code=403,
                            content={
                                "detail": "View Admin has read-only access. You do not have permission to add, edit, delete, approve, or perform any actions."
                            },
                            headers={
                                "Access-Control-Allow-Origin": origin,
                                "Access-Control-Allow-Credentials": "true",
                                "Access-Control-Allow-Methods": "*",
                                "Access-Control-Allow-Headers": "*",
                            }
                        )
    response = await call_next(request)
    return response

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    import traceback
    traceback.print_exc()
    err_str = str(exc)
    origin = request.headers.get("origin") or "*"
    cors_headers = {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "*",
        "Access-Control-Allow-Headers": "*",
    }
    if "OperationalError" in type(exc).__name__ or "SSL connection" in err_str or "connection to server" in err_str:
        return JSONResponse(
            status_code=503,
            content={"detail": "Database connection is temporarily reconnecting. Please retry in a few seconds."},
            headers=cors_headers
        )
    return JSONResponse(
        status_code=500,
        content={"detail": f"Server error: {err_str[:120]}"},
        headers=cors_headers
    )

# Static Uploads directory
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# AWS S3 Configuration
S3_BUCKET_NAME = os.getenv("AWS_S3_BUCKET_NAME")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
s3_client = boto3.client("s3", region_name=AWS_REGION)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.post("/api/admin/clean-mock-data")
def clean_mock_data_endpoint(db: OrmSession = Depends(get_db)):
    try:
        from sqlalchemy import text
        mock_emails = [
            "eric_test_surfer@gmail.com", "group_lead@gmail.com", "aquaticsurfer2@gmail.com",
            "test_athlete_1785994540@example.com", "tt@gamil.com", "test@g.com"
        ]
        
        # 1. Delete mock heat participants
        try:
            db.execute(text("""
                DELETE FROM mock_heat_participants 
                WHERE heat_id IN (
                    SELECT id FROM mock_heats WHERE coach_id IN (
                        SELECT id FROM instructors WHERE user_id IN (
                            SELECT id FROM users WHERE email LIKE 'sso_user_%' OR email LIKE 'test_athlete_%' OR email IN :mock_list
                        )
                    )
                )
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        # 2. Delete mock heats
        try:
            db.execute(text("""
                DELETE FROM mock_heats 
                WHERE coach_id IN (
                    SELECT id FROM instructors WHERE user_id IN (
                        SELECT id FROM users WHERE email LIKE 'sso_user_%' OR email LIKE 'test_athlete_%' OR email IN :mock_list
                    )
                )
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        # 3. Delete mock sessions
        try:
            db.execute(text("""
                DELETE FROM sessions 
                WHERE student_id IN (
                    SELECT id FROM students WHERE email LIKE 'sso_user_%' OR email LIKE 'test_athlete_%' OR email IN :mock_list
                )
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        # 4. Delete mock badges
        try:
            db.execute(text("""
                DELETE FROM badges 
                WHERE student_id IN (
                    SELECT id FROM students WHERE email LIKE 'sso_user_%' OR email LIKE 'test_athlete_%' OR email IN :mock_list
                )
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        # 5. Delete mock instructors & students
        try:
            db.execute(text("""
                DELETE FROM instructors 
                WHERE user_id IN (
                    SELECT id FROM users WHERE email LIKE 'sso_user_%' OR email LIKE 'test_athlete_%' OR email IN :mock_list
                )
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        try:
            db.execute(text("""
                DELETE FROM students 
                WHERE email LIKE 'sso_user_%' 
                   OR email LIKE 'test_athlete_%'
                   OR email IN :mock_list
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        # 6. Delete mock users
        try:
            db.execute(text("""
                DELETE FROM users 
                WHERE email LIKE 'sso_user_%' 
                   OR email LIKE 'test_athlete_%'
                   OR email IN :mock_list
            """), {"mock_list": tuple(mock_emails)})
            db.commit()
        except Exception:
            db.rollback()

        return {"status": "success", "message": "All AI test mock data successfully cleaned! All user data preserved."}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Clean error: {str(e)}")


def calculate_age_from_dob(dob_str):
    if not dob_str: return None
    try:
        dob = datetime.strptime(dob_str, "%Y-%m-%d")
        today = datetime.today()
        return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    except:
        return None


from fastapi import Depends

# ─── Pydantic Schemas ─────────────────────────────────────────────────────────

class InstructorCreate(BaseModel):
    name: str
    email: Optional[str] = ""
    phone: Optional[str] = ""
    password: Optional[str] = ""
    dob: Optional[str] = ""
    age: Optional[int] = 28
    gender: str = "Male"
    fitness_level: str = "Elite"
    experience: str = "2 Years"
    certifications: List[str] = []
    languages: Optional[Any] = ["English"]
    image: Optional[str] = ""
    school: Optional[str] = "Individual / Freelance Coach"
    location: Optional[str] = ""
    bio: Optional[str] = ""


class StudentCreate(BaseModel):
    name: str
    email: str
    level: str
    instructor_id: Optional[int] = None
    image: Optional[str] = ""
    last_active: Optional[str] = "Today"
    dob: Optional[str] = ""
    age: Optional[int] = None
    gender: Optional[str] = "Male"
    whatsapp_number: Optional[str] = ""
    guests_count: Optional[int] = 0
    course_duration: Optional[str] = "3 Days Course"
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""
    session_time: Optional[str] = None
    swimming_ability: Optional[str] = "Swimmer" # "Swimmer" / "Non-Swimmer"
    reminder_preference: Optional[str] = "WhatsApp Text"
    reminder_sent: Optional[bool] = False
    guests_details: Optional[List[dict]] = []
    invite_token: Optional[str] = None
    password: Optional[str] = None # Admin can set initial password directly
    school: Optional[str] = ""


class SessionCreate(BaseModel):
    date: str
    time: str
    duration_mins: Optional[int] = 60
    student_id: int
    instructor_id: int
    instructor_ids: Optional[List[int]] = None
    instructor: Optional[str] = None
    location: str
    condition: str
    type: str
    status: Optional[str] = "Upcoming"
    notes: Optional[str] = ""
    video_url: Optional[str] = ""
    image_url: Optional[str] = ""
    group_name: Optional[str] = ""
    student_name: Optional[str] = None
    guest_name: Optional[str] = None


class SessionUpdate(BaseModel):
    date: Optional[str] = None
    time: Optional[str] = None
    duration_mins: Optional[int] = None
    student_id: Optional[int] = None
    instructor_id: Optional[int] = None
    instructor_ids: Optional[List[int]] = None
    instructor: Optional[str] = None
    location: Optional[str] = None
    condition: Optional[str] = None
    type: Optional[str] = None
    level: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None
    video_url: Optional[str] = None
    image_url: Optional[str] = None
    group_name: Optional[str] = None
    attendance: Optional[str] = None
    student_name: Optional[str] = None
    guest_name: Optional[str] = None


class SessionBulkCreate(BaseModel):
    date: str
    time: str
    duration_mins: Optional[int] = 60
    student_ids: List[int]
    students_data: Optional[List[dict]] = None
    instructor_id: int
    instructor_ids: Optional[List[int]] = None
    instructor: Optional[str] = None
    location: str
    condition: str
    type: str
    status: Optional[str] = "Upcoming"
    notes: Optional[str] = ""
    video_url: Optional[str] = ""
    image_url: Optional[str] = ""
    group_name: Optional[str] = ""


class SaveSlotsRequest(BaseModel):
    school_id: Optional[int] = None
    school_name: Optional[str] = None
    date: Optional[str] = None
    slots: List[Any] = []
    settings: Optional[Dict[str, Any]] = None


class SaveSessionDraftRequest(BaseModel):
    school_id: Optional[int] = None
    school_name: Optional[str] = None
    date: str
    draft_data: Dict[str, Any] = {}


class SlotAllocationItem(BaseModel):
    time: str
    duration_mins: Optional[int] = 120
    student_ids: List[int] = []
    students_data: Optional[List[Dict[str, Any]]] = None
    location: Optional[str] = "Main Beach"


class ConfirmSlotsRequest(BaseModel):
    date: str
    location: Optional[str] = "Main Beach"
    school: Optional[str] = ""
    slot_allocations: List[SlotAllocationItem] = []


class SchoolCreate(BaseModel):
    name: str
    owner: str
    email: str
    phone: Optional[str] = ""
    country: str
    city: str
    instructor_count: Optional[str] = ""
    website: Optional[str] = ""


class UserSignup(BaseModel):
    email: str
    password: str
    role: str # "athlete", "coach", "admin"
    name: str
    image: Optional[str] = ""
    # Athlete fields
    gender: Optional[str] = "Male"
    level: Optional[str] = "Beginner"
    swimming_ability: Optional[str] = "Swimmer"
    stance: Optional[str] = "regular"
    dob: Optional[str] = ""
    age: Optional[int] = None
    division: Optional[str] = ""
    phone: Optional[str] = ""
    whatsapp_number: Optional[str] = ""
    guests_count: Optional[int] = 0
    course_duration: Optional[str] = "3 Days Course"
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""
    session_time: Optional[str] = None
    reminder_preference: Optional[str] = "WhatsApp Text"
    guests_details: Optional[List[dict]] = []
    # Coach fields
    specializations: Optional[List[str]] = []
    rates: Optional[str] = ""
    location: Optional[str] = ""
    school: Optional[str] = ""
    school_location: Optional[str] = ""
    certifications: Optional[Union[List[str], str]] = []
    bio: Optional[str] = ""
    languages: Optional[Union[List[str], str]] = []
    # Invite token (pre-links to an existing student record created by admin)
    invite_token: Optional[str] = None
    # School batch invite code (locks school and limits total capacity)
    invite_code: Optional[str] = None
    # Purge previous account if one with this email was scheduled for deletion
    purge_previous: Optional[bool] = False


class SchoolInviteCreate(BaseModel):
    school: str
    max_count: int = 1
    course_duration: Optional[str] = "3 Days Course"
    start_date: Optional[str] = None
    session_time: Optional[str] = None
    nickname: Optional[str] = ""


class SchoolInviteUpdate(BaseModel):
    nickname: Optional[str] = ""


class UserLogin(BaseModel):
    email: str
    password: str
    role: Optional[str] = None
    restore: Optional[bool] = False



class SSOLogin(BaseModel):
    provider: str # "google" or "apple"
    social_id: str
    email: str
    name: str
    role: Optional[str] = None
    image: Optional[str] = ""
    dob: Optional[str] = ""
    age: Optional[int] = None


class StudentUpdate(BaseModel):
    name: Optional[str] = None
    level: Optional[str] = None
    bio: Optional[str] = None
    gender: Optional[str] = None
    swimming_ability: Optional[str] = None
    stance: Optional[str] = None
    dob: Optional[str] = None
    age: Optional[int] = None
    division: Optional[str] = None
    surf_stats: Optional[dict] = None
    performance_logs: Optional[List[str]] = None
    whatsapp_number: Optional[str] = None
    guests_count: Optional[int] = None
    course_duration: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    session_time: Optional[str] = None
    reminder_preference: Optional[str] = None
    reminder_sent: Optional[bool] = None
    guests_details: Optional[List[dict]] = None
    image: Optional[str] = None
    instructor_id: Optional[int] = None
    school: Optional[str] = None
    approval_status: Optional[str] = None


class InstructorUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    dob: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    bio: Optional[str] = None
    experience: Optional[str] = None
    fitness_level: Optional[str] = None
    specializations: Optional[List[str]] = None
    rates: Optional[str] = None
    location: Optional[str] = None
    certifications: Optional[List[str]] = None
    languages: Optional[Any] = None
    image: Optional[str] = None
    school: Optional[str] = None
    is_active: Optional[bool] = None
    is_head_coach: Optional[bool] = None


class InstructorReviewCreate(BaseModel):
    student_name: str
    student_id: Optional[int] = None
    rating: int = 5
    comment: str
    date: Optional[str] = None


class LeaveRequestCreate(BaseModel):
    start_date: str
    end_date: str
    leave_type: Optional[str] = "Casual Leave"
    reason: Optional[str] = ""


class LeaveStatusUpdate(BaseModel):
    status: str
    admin_notes: Optional[str] = ""


class NutritionLogCreate(BaseModel):
    date: str
    calories: int
    hydration_liters: float
    protein_g: int
    carbs_g: int
    fats_g: int
    meal_timing: Optional[str] = ""


class SCLogCreate(BaseModel):
    date: str
    workout_details: str
    mobility_notes: Optional[str] = ""
    sleep_score: int
    recovery_score: int
    injury_notes: Optional[str] = ""


class TechnicalLogCreate(BaseModel):
    date: str
    session_notes: str
    wave_count: int
    board_setup: Optional[str] = ""
    wave_type: Optional[str] = ""
    video_url: Optional[str] = ""


class MentalLogCreate(BaseModel):
    date: str
    pre_heat_anxiety: int
    focus_level: int
    reflection_notes: Optional[str] = ""


class MockHeatCreate(BaseModel):
    student_id: int
    coach_id: int
    duration_mins: Optional[int] = 20
    strategy_focus: Optional[str] = ""


class MockHeatWaveCreate(BaseModel):
    score: float
    notes: Optional[str] = ""
    timestamp: Optional[str] = ""


class MockHeatComplete(BaseModel):
    strategy_execution: Optional[str] = ""


class MarketplaceItemCreate(BaseModel):
    title: str
    price: float
    category: str
    description: Optional[str] = ""


class UserReportUpdate(BaseModel):
    status: str  # "Resolved" or "Dismissed"


class IntegrationKeyCreate(BaseModel):
    app_name: str
    webhook_url: Optional[str] = ""


# ─── Helper ───────────────────────────────────────────────────────────────────

def leave_to_dict(l: InstructorLeave):
    inst = l.instructor_rel
    safe_img = (inst.image if inst and inst.image else "")
    if "unsplash.com" in safe_img or "1500648767791" in safe_img:
        safe_img = ""
    return {
        "id": l.id,
        "instructor_id": l.instructor_id,
        "instructor_name": inst.name if inst else "Unknown Coach",
        "instructor_email": (inst.email or (inst.user_rel.email if inst and inst.user_rel else "")) if inst else "",
        "instructor_avatar": safe_img,
        "school": l.school or (inst.school if inst else "") or "Individual / Freelance Coach",
        "leave_type": l.leave_type or "Casual Leave",
        "start_date": l.start_date,
        "end_date": l.end_date,
        "total_days": l.total_days or 1,
        "reason": l.reason or "",
        "status": l.status or "Pending",
        "admin_notes": l.admin_notes or "",
        "created_at": l.created_at.strftime("%Y-%m-%d %H:%M") if l.created_at else "",
        "updated_at": l.updated_at.strftime("%Y-%m-%d %H:%M") if l.updated_at else "",
    }


def instructor_to_dict(i: Instructor, target_date: Optional[str] = None):
    has_pwd = False
    plain_pwd = ""
    if i.user_rel:
        has_pwd = bool(i.user_rel.password_hash or i.user_rel.password_plain)
        plain_pwd = i.user_rel.password_plain or ""
    safe_img = i.image or ""
    if "unsplash.com" in safe_img or "1500648767791" in safe_img:
        safe_img = ""

    today_str = (target_date.strip()[:10] if target_date else datetime.utcnow().strftime("%Y-%m-%d"))
    is_on_leave = False
    active_leave_info = None
    approved_leaves = []
    try:
        for l in getattr(i, 'leaves', []):
            if l.status == "Approved":
                leave_item = {
                    "id": l.id,
                    "leave_type": l.leave_type,
                    "start_date": l.start_date,
                    "end_date": l.end_date,
                    "reason": l.reason or "",
                    "total_days": l.total_days or 1
                }
                approved_leaves.append(leave_item)
                if l.start_date <= today_str <= l.end_date:
                    is_on_leave = True
                    active_leave_info = leave_item
    except Exception:
        pass

    raw_langs = getattr(i, 'languages', None)
    langs_list = []
    if raw_langs:
        try:
            if isinstance(raw_langs, str):
                trimmed = raw_langs.strip()
                if trimmed.startswith('[') and trimmed.endswith(']'):
                    parsed = json.loads(trimmed)
                    langs_list = parsed if isinstance(parsed, list) else [parsed]
                else:
                    langs_list = [l.strip() for l in trimmed.split(',') if l.strip()]
            elif isinstance(raw_langs, list):
                langs_list = raw_langs
        except Exception:
            langs_list = [raw_langs] if isinstance(raw_langs, str) else []
    if not langs_list:
        langs_list = ["English"]

    return {
        "id": i.id,
        "unique_code": getattr(i, "unique_code", None) or f"INS-{i.id}",
        "name": i.name,
        "email": i.email or (i.user_rel.email if i.user_rel else ""),
        "phone": getattr(i, "phone", "") or (getattr(i.user_rel, "phone", "") if i.user_rel else "") or "",
        "dob": i.dob or "",
        "age": i.age,
        "gender": i.gender,
        "fitness_level": i.fitness_level,
        "experience": i.experience,
        "certifications": json.loads(i.certifications) if i.certifications else [],
        "languages": langs_list,
        "image": safe_img,
        "bio": i.bio or "",
        "specializations": json.loads(i.specializations) if i.specializations else [],
        "rates": i.rates or "",
        "location": i.location or "",
        "reviews": json.loads(i.reviews) if i.reviews else [],
        "school": i.school or "Individual / Freelance Coach",
        "is_active": True if getattr(i, 'is_active', None) is None else bool(i.is_active),
        "approval_status": getattr(i, 'approval_status', None) or (i.user_rel.approval_status if i.user_rel else "approved"),
        "is_head_coach": bool(getattr(i, 'is_head_coach', False)),
        "user_id": i.user_id,
        "has_password": has_pwd,
        "is_on_leave": is_on_leave,
        "active_leave": active_leave_info,
        "approved_leaves": approved_leaves,
        "created_at": i.user_rel.created_at.isoformat() if (i.user_rel and getattr(i.user_rel, "created_at", None)) else "",
    }


def student_to_dict(s: Student):
    # Dynamic calculations for course progress & WhatsApp formatting
    raw_wa = s.whatsapp_number or ""
    clean_digits = "".join(filter(str.isdigit, raw_wa))
    if clean_digits and not (clean_digits.startswith("91") and len(clean_digits) > 10):
        if len(clean_digits) == 10:
            clean_digits = "91" + clean_digits
    
    # Parse duration total days
    dur_str = s.course_duration or "3 Days Course"
    total_days = 3
    for token in dur_str.split():
        if token.isdigit():
            total_days = int(token)
            break
            
    # Calculate which day & remaining days
    which_day = 1
    remaining_days = total_days - 1
    if s.start_date:
        try:
            # support formats: YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, etc.
            s_date = None
            for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d %b %Y"):
                try:
                    s_date = datetime.strptime(s.start_date.strip(), fmt).date()
                    break
                except Exception:
                    pass
            if s_date:
                today = date.today()
                diff = (today - s_date).days + 1
                if diff < 1:
                    which_day = 1
                    remaining_days = total_days
                elif diff > total_days:
                    which_day = total_days
                    remaining_days = 0
                else:
                    which_day = diff
                    remaining_days = max(0, total_days - which_day)
        except Exception:
            pass

    # Build custom WhatsApp template message and direct link
    student_name = s.name or "Surfer"
    sess_disp = f" at {s.session_time}" if s.session_time else ""
    today_disp = date.today().strftime("%d %b %Y")
    wa_msg = (
        f"Hi {student_name}! Your upcoming surf session is{sess_disp}. "
        f"Date: {today_disp}. Report at the front desk 15 mins prior. "
        f"The only viable transport to the surf spot is by boat. "
        f"Location: https://maps.google.com"
    )
    import urllib.parse
    wa_link = f"https://wa.me/{clean_digits}?text={urllib.parse.quote(wa_msg)}" if clean_digits else ""

    computed_age = calculate_age_from_dob(s.dob) if s.dob else s.age
    safe_student_img = s.image or ""
    if "unsplash.com" in safe_student_img or "1500648767791" in safe_student_img:
        safe_student_img = ""

    # Accompanying guests
    parsed_guests = []
    if s.guests_details:
        try:
            parsed_guests = json.loads(s.guests_details)
            if not isinstance(parsed_guests, list):
                parsed_guests = []
        except Exception:
            parsed_guests = []
    actual_guests_count = len(parsed_guests)

    return {
        "id": s.id,
        "unique_code": getattr(s, "unique_code", None) or f"STU-{s.id}",
        "name": s.name,
        "email": s.email,
        "level": s.level,
        "instructor_id": s.instructor_id,
        "instructor": s.instructor_rel.name if s.instructor_rel else "",
        "image": safe_student_img,
        "last_active": s.last_active or "",
        "bio": s.bio or "",
        "dob": s.dob or "",
        "age": computed_age,
        "gender": s.gender or ("Female" if "women" in (s.division or "").lower() or "girl" in (s.division or "").lower() else "Male"),
        "division": s.division or "",
        "stance": s.stance or "regular",
        "surf_stats": json.loads(s.surf_stats) if s.surf_stats else {},
        "performance_logs": json.loads(s.performance_logs) if s.performance_logs else [],
        "user_id": s.user_id,
        # Aquatic Indica Fields
        "whatsapp_number": s.whatsapp_number or "",
        "guests_count": actual_guests_count,
        "course_duration": s.course_duration or "3 Days Course",
        "start_date": s.start_date or "",
        "end_date": s.end_date or "",
        "session_time": s.session_time or "",
        "swimming_ability": s.swimming_ability or "Swimmer",
        "reminder_preference": s.reminder_preference or "WhatsApp Text",
        "reminder_sent": bool(s.reminder_sent),
        "guests_details": parsed_guests,
        "which_day": which_day,
        "remaining_days": remaining_days,
        "total_days": total_days,
        "wa_link": wa_link,
        "has_password": bool(s.user_rel and s.user_rel.password_hash),
        "school": s.school or "",
        "approval_status": s.approval_status or "approved",
        "first_login_mail_sent": bool(getattr(s, "first_login_mail_sent", False)),
        "session_count": len(s.sessions) if s.sessions else 0,
    }


def session_to_dict(s: SurfSession, db: Optional[OrmSession] = None):
    disp_student = getattr(s, 'student_name', None)
    if not disp_student or not disp_student.strip():
        disp_student = s.student_rel.name if s.student_rel else ""
    g_name = getattr(s, 'guest_name', None) or ""

    # Safely obtain db session using global inspect
    db_sess = db
    if not db_sess:
        try:
            s_insp = inspect(s)
            db_sess = s_insp.session if s_insp else None
        except Exception:
            db_sess = None

    phone = ""
    whatsapp = ""
    if s.student_rel:
        phone = s.student_rel.whatsapp_number or ""
        whatsapp = s.student_rel.whatsapp_number or ""
        if g_name and getattr(s.student_rel, 'guests_details', None):
            try:
                raw_g = s.student_rel.guests_details
                g_list = json.loads(raw_g) if isinstance(raw_g, str) else raw_g
                if isinstance(g_list, list):
                    for gd in g_list:
                        if isinstance(gd, dict) and gd.get("name", "").strip().lower() == g_name.strip().lower():
                            g_phone = gd.get("whatsapp_number") or gd.get("phone") or ""
                            if g_phone:
                                phone = g_phone
                                whatsapp = g_phone
                                break
            except Exception:
                pass

    if not getattr(s, 'student_rel', None) and not phone and disp_student and db_sess:
        try:
            matched_st = db_sess.query(Student).filter(func.lower(Student.name) == disp_student.strip().lower()).first()
            if matched_st and matched_st.whatsapp_number:
                phone = matched_st.whatsapp_number
                whatsapp = matched_st.whatsapp_number
        except Exception:
            pass

    st_level = ""
    if s.student_rel and s.student_rel.level:
        st_level = s.student_rel.level
    if g_name and s.student_rel and s.student_rel.guests_details:
        try:
            raw_g = s.student_rel.guests_details
            g_list = json.loads(raw_g) if isinstance(raw_g, str) else raw_g
            if isinstance(g_list, list):
                for gd in g_list:
                    if isinstance(gd, dict) and gd.get("name", "").strip().lower() == g_name.strip().lower():
                        if gd.get("level"):
                            st_level = gd.get("level")
                            break
        except Exception:
            pass
    if not st_level:
        st_level = s.type or "Beginner"

    # Resolve multiple instructors
    inst_ids = []
    inst_names = []
    raw_inst_ids = getattr(s, 'instructor_ids', None)
    if raw_inst_ids:
        try:
            parsed = json.loads(raw_inst_ids) if isinstance(raw_inst_ids, str) else raw_inst_ids
            if isinstance(parsed, list):
                inst_ids = [int(x) for x in parsed if str(x).isdigit()]
        except Exception:
            pass

    # Extract all coach names from notes if present (e.g. "Coaches: Vishal, Dhanya")
    notes_coach_names = []
    if s.notes and "Coaches:" in s.notes:
        try:
            import re
            m = re.search(r"Coaches:\s*([^-\n]+)", s.notes)
            if m:
                extracted = m.group(1).strip()
                if extracted and extracted != "Staff":
                    notes_coach_names = [n.strip() for n in extracted.split(",") if n.strip()]
        except Exception:
            pass

    # If notes has multiple coach names, look up their instructor IDs in DB
    # ONLY if inst_ids is empty (legacy sessions without explicit instructor_ids) do we match from notes
    if not inst_ids and notes_coach_names and db_sess:
        try:
            from sqlalchemy import func
            lower_names = [n.lower() for n in notes_coach_names]
            q = db_sess.query(Instructor).filter(func.lower(Instructor.name).in_(lower_names))
            if s.school:
                q = q.filter(func.lower(Instructor.school) == s.school.lower())
            matched_from_notes = q.all()
            for mi in matched_from_notes:
                if mi.id not in inst_ids:
                    inst_ids.append(mi.id)
        except Exception:
            pass

    if s.instructor_id and s.instructor_id not in inst_ids:
        inst_ids.insert(0, s.instructor_id)

    if inst_ids and db_sess:
        try:
            matched_insts = db_sess.query(Instructor).filter(Instructor.id.in_(inst_ids)).all()
            inst_map = {mi.id: mi.name for mi in matched_insts}
            inst_names = [inst_map[i_id] for i_id in inst_ids if i_id in inst_map]
        except Exception:
            pass

    # Include any coach name from notes that was not matched in the DB
    for nc in notes_coach_names:
        if not any(nc.lower() == n.lower() for n in inst_names):
            inst_names.append(nc)

    if not inst_names and s.instructor_rel:
        inst_names = [s.instructor_rel.name]

    resolved_instructor_name = ", ".join(inst_names) if inst_names else (s.instructor_rel.name if s.instructor_rel else "")

    st_obj = s.student_rel
    if not st_obj and s.student_id and db_sess:
        try:
            st_obj = db_sess.query(Student).filter(Student.id == s.student_id).first()
        except Exception:
            pass

    resolved_start_date = getattr(st_obj, 'start_date', '') if st_obj else ''
    resolved_course_duration = getattr(st_obj, 'course_duration', '') if st_obj else ''

    # Parse wave count and technique score from notes if present
    parsed_wave_count = None
    parsed_score = None
    if s.notes:
        try:
            import re
            wm = re.search(r"Wave Count:\s*(\d+)", s.notes, re.IGNORECASE)
            if wm:
                parsed_wave_count = int(wm.group(1))
            sm = re.search(r"(?:Coach (?:Rating|Score)|Technique Score|Score):\s*(\d+)", s.notes, re.IGNORECASE)
            if not sm:
                sm = re.search(r"\[\s*(\d+)\s*(?:out of|/)\s*100\s*\]", s.notes, re.IGNORECASE)
            if sm:
                parsed_score = int(sm.group(1))
            else:
                # Extract points out of 10 from notes: e.g. [6 out of 10], [5/10], (7 out of 10)
                ten_matches = re.findall(r"(?:\[|\()?\s*(\d+(?:\.\d+)?)\s*(?:out of|/)\s*10\s*(?:\]|\))?", s.notes, re.IGNORECASE)
                if ten_matches:
                    pts = [float(p) for p in ten_matches if p]
                    if pts:
                        avg_pt = sum(pts) / len(pts)
                        parsed_score = int(round(avg_pt * 10))
        except Exception:
            pass

    return {
        "id": s.id,
        "date": s.date,
        "time": s.time,
        "duration_mins": s.duration_mins,
        "student_id": s.student_id,
        "student": disp_student,
        "student_name": disp_student,
        "guest_name": g_name,
        "is_guest": bool(g_name and g_name.strip()),
        "phone": phone,
        "whatsapp_number": whatsapp,
        "school": (st_obj.school if st_obj and st_obj.school else (s.instructor_rel.school if (s.instructor_rel and s.instructor_rel.school) else "")),
        "instructor_id": s.instructor_id,
        "instructor_ids": inst_ids if inst_ids else ([s.instructor_id] if s.instructor_id else []),
        "instructor": resolved_instructor_name,
        "primary_instructor": s.instructor_rel.name if s.instructor_rel else (st_obj.instructor_rel.name if (st_obj and getattr(st_obj, 'instructor_rel', None)) else (inst_names[0] if inst_names else "")),
        "instructor_name": s.instructor_rel.name if s.instructor_rel else (st_obj.instructor_rel.name if (st_obj and getattr(st_obj, 'instructor_rel', None)) else (inst_names[0] if inst_names else "")),
        "instructors_list": inst_names if inst_names else ([s.instructor_rel.name] if s.instructor_rel else []),
        "location": s.location,
        "condition": s.condition,
        "type": s.type,
        "level": st_level,
        "status": s.status,
        "notes": s.notes or "",
        "video_url": s.video_url or "",
        "image_url": getattr(s, 'image_url', '') or "",
        "group_name": getattr(s, 'group_name', '') or "",
        "start_date": resolved_start_date or "",
        "course_duration": resolved_course_duration or "",
        "attendance": getattr(s, 'attendance', '') or "",
        "score": parsed_score if parsed_score is not None else getattr(s, 'score', None),
        "technique_score": parsed_score if parsed_score is not None else getattr(s, 'score', None),
        "wave_count": parsed_wave_count,
        "waves_caught": parsed_wave_count,
        "waves_ridden": parsed_wave_count,
    }


# ─── Root ─────────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"message": "AI Surf API — Database Connected ✅"}


from fastapi import Header

def get_current_user(authorization: Optional[str] = Header(None), db: OrmSession = Depends(get_db)):
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid token format")
    token = authorization.split(" ")[1]
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user_id = payload.get("user_id")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    if user.deletion_scheduled_at:
        elapsed = datetime.utcnow() - user.deletion_scheduled_at
        if elapsed.total_seconds() > 7 * 86400:
            delete_user_by_id(user.id, db)
            raise HTTPException(status_code=401, detail="Account deleted (7-day retention grace period expired).")
        else:
            raise HTTPException(status_code=403, detail="Account is scheduled for deletion. Please log in to retain and restore your account.")
    if user.is_active is False:
        raise HTTPException(status_code=403, detail="Your account has been deactivated by administrator.")
    if user.role == "admin" and user.email:
        sch = db.query(School).filter(func.lower(School.email) == user.email.lower()).first()
        if sch and sch.is_active is False:
            raise HTTPException(status_code=403, detail="This school account has been deactivated. Actions are disabled.")
    return user


def require_auth(authorization: Optional[str] = Header(None), db: OrmSession = Depends(get_db)) -> Dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization.split(" ", 1)[1].strip()
    payload = verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    role = (payload.get("role") or "").lower().strip()
    email = (payload.get("email") or "").lower().strip()
    user_id = payload.get("user_id")
    school = (payload.get("school") or "").strip()
    student_id = payload.get("student_id")
    instructor_id = payload.get("instructor_id")

    if user_id and not (role == "superadmin" and user_id == 99999):
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        if user.deletion_scheduled_at:
            raise HTTPException(status_code=403, detail="Account scheduled for deletion")
        if user.is_active is False:
            raise HTTPException(status_code=403, detail="Account deactivated")
        if role != "superadmin":
            role = (user.role or role).lower().strip()
        email = (user.email or email).lower().strip()
        if not school:
            school = (getattr(user, "school_name", "") or "").strip()
        if role in ("admin", "school_admin") and not school and email:
            sch_row = db.query(School).filter(func.lower(School.email) == email).first()
            if sch_row:
                school = (sch_row.name or "").strip()
        if role in ("athlete", "student", "user") and not student_id:
            st_row = db.query(Student).filter(Student.user_id == user.id).first()
            if not st_row and email:
                st_row = db.query(Student).filter(func.lower(Student.email) == email).first()
            if st_row:
                student_id = st_row.id
                if not school:
                    school = (st_row.school or "").strip()
        if role in ("coach", "head_coach", "instructor") and not instructor_id:
            inst_row = db.query(Instructor).filter(Instructor.user_id == user.id).first()
            if not inst_row and email:
                inst_row = db.query(Instructor).filter(func.lower(Instructor.email) == email).first()
            if inst_row:
                instructor_id = inst_row.id
                if not school:
                    school = (inst_row.school or "").strip()

    return {
        "user_id": user_id,
        "role": role,
        "email": email,
        "school": school,
        "student_id": student_id,
        "instructor_id": instructor_id,
        "is_superadmin": role == "superadmin",
        "is_student": role in ("athlete", "student", "user"),
        "is_coach": role in ("coach", "head_coach", "instructor"),
        "is_admin": role in ("admin", "guest_admin", "school_admin", "superadmin"),
    }


def require_superadmin(auth: Dict[str, Any] = Depends(require_auth)) -> Dict[str, Any]:
    if not auth.get("is_superadmin"):
        raise HTTPException(status_code=403, detail="Super Admin access required")
    return auth


def _assert_school_access(auth: Dict[str, Any], target_school: Optional[str]):
    if auth.get("is_superadmin"):
        return
    tgt = (target_school or "").strip().lower()
    if tgt in ("all", "superadmin", "super admin"):
        raise HTTPException(status_code=403, detail="Cross-school access denied")
    auth_sch = (auth.get("school") or "").strip().lower()
    if not auth_sch or not tgt or auth_sch != tgt:
        raise HTTPException(status_code=403, detail="Access denied for another school")


def _assert_student_access(auth: Dict[str, Any], student: Student):
    if auth.get("is_superadmin"):
        return
    if auth.get("is_student"):
        matches_id = bool(auth.get("student_id") and int(auth["student_id"]) == int(student.id))
        matches_uid = bool(auth.get("user_id") and student.user_id and int(auth["user_id"]) == int(student.user_id))
        matches_email = bool(auth.get("email") and student.email and auth["email"] == student.email.strip().lower())
        if not (matches_id or matches_uid or matches_email):
            raise HTTPException(status_code=403, detail="You can only access your own student profile")
        return
    if auth.get("is_coach") and auth.get("instructor_id") and student.instructor_id == auth.get("instructor_id"):
        return
    _assert_school_access(auth, student.school)


def make_user_response(user: User, db_session: Optional[OrmSession] = None):
    from sqlalchemy import inspect
    res = {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "guest_role": getattr(user, "guest_role", None) if user.role == "guest_admin" else None,
        "is_view_admin": bool(user.role == "guest_admin" and getattr(user, "guest_role", None) == "view_admin"),
        "is_main_admin": bool(user.role == "guest_admin" and getattr(user, "guest_role", None) != "view_admin"),
        "auth_provider": user.auth_provider,
        "created_by_school": user.created_by_school,
        "is_head_coach": bool(user.role in ["coach", "head_coach"] and getattr(user, "is_head_coach", False)),
        "approval_status": "approved" if user.role in ["admin", "superadmin"] else (getattr(user, "approval_status", "approved") or "approved"),
        "deletion_scheduled_at": user.deletion_scheduled_at.isoformat() if getattr(user, "deletion_scheduled_at", None) else None,
    }

    session = db_session
    if not session:
        try:
            session = inspect(user).session
        except Exception:
            session = None

    student_obj = user.student
    if not student_obj and user.role == "athlete" and session:
        if user.email:
            st_candidates = session.query(Student).filter(func.lower(Student.email) == user.email.lower().strip()).all()
            if st_candidates:
                candidates_linked = [c for c in st_candidates if c.user_id == user.id]
                if candidates_linked:
                    student_obj = candidates_linked[0]
                else:
                    def count_st_sess(st):
                        return session.query(SurfSession).filter(SurfSession.student_id == st.id).count()
                    student_obj = max(st_candidates, key=count_st_sess)
        if not student_obj and user.id:
            student_obj = session.query(Student).filter(Student.user_id == user.id).first()
        if student_obj and not student_obj.user_id:
            student_obj.user_id = user.id
            try:
                session.commit()
                session.refresh(student_obj)
            except Exception:
                session.rollback()
        if not student_obj:
            st_name = getattr(user, "name", None) or (user.email.split("@")[0].replace(".", " ").title() if user.email else "Registered Surfer")
            student_obj = Student(
                user_id=user.id,
                name=st_name,
                email=user.email or "",
                level="Beginner",
                school="",
                approval_status="approved",
                swimming_ability="Swimmer"
            )
            session.add(student_obj)
            try:
                session.commit()
                session.refresh(student_obj)
            except Exception:
                session.rollback()

    instructor_obj = user.instructor
    if not instructor_obj and session:
        if user.id:
            instructor_obj = session.query(Instructor).filter(Instructor.user_id == user.id).first()
        if not instructor_obj and user.email:
            instructor_obj = session.query(Instructor).filter(func.lower(Instructor.email) == user.email.lower().strip()).first()
        if instructor_obj and not instructor_obj.user_id:
            instructor_obj.user_id = user.id
            try:
                session.commit()
                session.refresh(instructor_obj)
            except Exception:
                session.rollback()

    if student_obj:
        res["student_id"] = student_obj.id
        res["student_code"] = getattr(student_obj, "unique_code", None) or f"STU-{student_obj.id}"
        res["name"] = student_obj.name
        res["image"] = student_obj.image or getattr(user, "image", None) or ""
        res["phone"] = student_obj.whatsapp_number or getattr(user, "phone", None) or ""
        res["whatsapp_number"] = student_obj.whatsapp_number or getattr(user, "phone", None) or ""
        res["school"] = student_obj.school or getattr(user, "school_name", "") or ""
        res["school_name"] = student_obj.school or getattr(user, "school_name", "") or ""
        res["course_duration"] = student_obj.course_duration or "3 Days Course"
        res["start_date"] = student_obj.start_date or ""
        res["end_date"] = student_obj.end_date or ""
        res["total_days"] = getattr(student_obj, "total_days", None) or 3
        # If student has no instructor directly, check their sessions
        inst_id = student_obj.instructor_id
        inst_name = student_obj.instructor_rel.name if student_obj.instructor_rel else ""
        if (not inst_name or inst_name == "Assigned Surf Coach") and session:
            sess = session.query(SurfSession).filter(
                SurfSession.student_id == student_obj.id
            ).order_by(SurfSession.id.desc()).first()
            if sess and sess.instructor_rel and sess.instructor_rel.name:
                inst_id = sess.instructor_id
                inst_name = sess.instructor_rel.name
        res["instructor_id"] = inst_id
        res["instructor"] = inst_name
        res["approval_status"] = getattr(student_obj, "approval_status", None) or res.get("approval_status", "approved")
        res["is_head_coach"] = False
        if getattr(user, "is_head_coach", False):
            user.is_head_coach = False
            if session:
                try:
                    session.commit()
                except Exception:
                    session.rollback()
        # Auto-sync user.name in database if student has specific name
        if student_obj.name and getattr(user, "name", None) != student_obj.name and session:
            user.name = student_obj.name
            try:
                session.commit()
            except Exception:
                session.rollback()
    elif instructor_obj:
        res["instructor_id"] = instructor_obj.id
        res["instructor_code"] = getattr(instructor_obj, "unique_code", None) or f"INS-{instructor_obj.id}"
        res["name"] = instructor_obj.name
        res["image"] = instructor_obj.image or getattr(user, "image", None) or ""
        # Auto-sync user.name in database if instructor has specific name
        if instructor_obj.name and getattr(user, "name", None) != instructor_obj.name and session:
            user.name = instructor_obj.name
            try:
                session.commit()
            except Exception:
                session.rollback()
        res["phone"] = instructor_obj.phone or getattr(user, "phone", None) or ""
        res["whatsapp_number"] = instructor_obj.phone or getattr(user, "phone", None) or ""
        res["school"] = instructor_obj.school or "Individual / Freelance Coach"
        res["dob"] = instructor_obj.dob or ""
        res["age"] = instructor_obj.age
        res["gender"] = instructor_obj.gender or "Male"
        res["fitness_level"] = instructor_obj.fitness_level or "Beginner"
        res["experience"] = instructor_obj.experience or "1"
        res["rates"] = instructor_obj.rates or ""
        res["location"] = instructor_obj.location or ""
        res["bio"] = instructor_obj.bio or ""
        res["languages"] = instructor_obj.languages
        res["certifications"] = instructor_obj.certifications
        res["specializations"] = instructor_obj.specializations
        res["is_active"] = instructor_obj.is_active
        res["approval_status"] = getattr(instructor_obj, "approval_status", None) or res.get("approval_status", "approved")
        res["is_head_coach"] = bool(getattr(instructor_obj, "is_head_coach", False)) or bool(getattr(user, "is_head_coach", False))
    elif user.role == "guest_admin":
        res["name"] = getattr(user, "name", None) or ("View Admin" if getattr(user, "guest_role", None) == "view_admin" else "Main Admin")
        res["image"] = getattr(user, "image", None) or ""
        res["phone"] = getattr(user, "phone", None) or ""
        res["school"] = getattr(user, "school_name", None) or ""
        res["school_name"] = getattr(user, "school_name", None) or ""
        res["school_id"] = getattr(user, "school_id", None)
        res["guest_role"] = getattr(user, "guest_role", None) or "main_admin"
        res["is_view_admin"] = bool(getattr(user, "guest_role", None) == "view_admin")
        res["is_main_admin"] = bool(getattr(user, "guest_role", None) != "view_admin")
    else:
        res["name"] = getattr(user, "name", None) or "School Admin"
        res["image"] = getattr(user, "image", None) or ""
        res["phone"] = getattr(user, "phone", None) or ""
        res["guest_role"] = None
        res["is_view_admin"] = False
        res["is_main_admin"] = False

    # Check matching school by school_id, school_name, or email
    try:
        session = db_session
        if not session:
            try:
                session = inspect(user).session
            except Exception:
                session = None
        if session:
            sch = None
            if getattr(user, "school_id", None):
                sch = session.query(School).filter(School.id == user.school_id).first()
            if not sch and getattr(user, "school_name", None) and user.school_name.strip().lower() != "school admin":
                sch = session.query(School).filter(func.lower(School.name) == user.school_name.lower().strip()).first()
            if not sch and instructor_obj and instructor_obj.school and instructor_obj.school.strip().lower() != "individual / freelance coach":
                sch = session.query(School).filter(func.lower(School.name) == instructor_obj.school.lower().strip()).first()
            if not sch and user.email:
                sch = session.query(School).filter(func.lower(School.email) == user.email.lower().strip()).first()
            if sch:
                res["school_name"] = sch.name
                res["school_id"] = sch.id
                res["school"] = sch.name
                # Ensure the user entity has this school saved
                if user.role == "admin":
                    if not getattr(user, "school_name", None) or user.school_name != sch.name or not getattr(user, "school_id", None):
                        try:
                            user.school_name = sch.name
                            user.school_id = sch.id
                            if not getattr(user, "name", None) and sch.owner:
                                user.name = sch.owner
                            session.commit()
                        except Exception:
                            pass
                sch_logo = getattr(sch, "logo", None) or ""
                sch_city = getattr(sch, "city", None) or ""
                sch_country = getattr(sch, "country", None) or ""
                res["school_logo"] = sch_logo
                res["school_city"] = sch_city
                res["school_country"] = sch_country
                res["school_location"] = sch_city
                res["location"] = res.get("location") or sch_city
                res["school_details"] = {
                    "id": sch.id,
                    "name": sch.name,
                    "owner": sch.owner,
                    "email": sch.email,
                    "logo": sch_logo,
                    "city": sch_city,
                    "country": sch_country,
                    "location": sch_city
                }
                if not res.get("image"):
                    res["image"] = sch_logo or getattr(user, "image", None) or ""
                if not res.get("phone"):
                    res["phone"] = sch.phone or getattr(user, "phone", None) or ""
                    res["whatsapp_number"] = sch.phone or getattr(user, "phone", None) or ""
                if getattr(user, "name", None) and user.name.strip():
                    res["name"] = user.name
                elif sch.owner and user.role == "admin":
                    res["name"] = sch.owner
    except Exception as e:
        pass
    # approval status fallback
    if user.role in ["admin", "superadmin"]:
        res["approval_status"] = "approved"
    else:
        user_st = getattr(user, "approval_status", None)
        if not user_st and user.student:
            user_st = getattr(user.student, "approval_status", None)
        res["approval_status"] = user_st or "approved"

    return res


# ─── Auth Routes ─────────────────────────────────────────────────────────────

@app.post("/api/auth/signup")
def auth_signup(data: UserSignup, request: Request, db: OrmSession = Depends(get_db)):
    role = data.role.lower().strip()
    if role not in ["athlete", "coach", "admin"]:
        raise HTTPException(status_code=400, detail="Invalid role specified")

    email_clean = data.email.lower().strip()
    existing = db.query(User).filter(
        func.lower(User.email) == email_clean
    ).first()
    if existing:
        if getattr(existing, "deletion_scheduled_at", None):
            elapsed = datetime.utcnow() - existing.deletion_scheduled_at
            if elapsed.total_seconds() > 7 * 86400:
                # 7-day retention grace period expired -> permanently delete and proceed with new account
                delete_user_by_id(existing.id, db)
            elif data.purge_previous:
                # User confirmed deletion of previous account associated with this email
                db.add(ActivityLog(
                    text=f"Previous account for {existing.email} was permanently deleted on new signup confirmation",
                    type="individual",
                    school=existing.school_name or ""
                ))
                delete_user_by_id(existing.id, db)
            else:
                days_left = max(1, 7 - elapsed.days)
                return JSONResponse(
                    status_code=409,
                    content={
                        "status": "previous_account_pending_deletion",
                        "pending_previous_account": True,
                        "days_remaining": days_left,
                        "deletion_scheduled_at": existing.deletion_scheduled_at.isoformat(),
                        "email": existing.email,
                        "previous_user_id": existing.id,
                        "previous_role": existing.role,
                        "message": f"A previous account associated with this email ({existing.email}) is currently scheduled for deletion ({days_left} day(s) remaining in the 7-day retention period). Would you like to permanently delete the previous account and its data to create this new account?"
                    }
                )
        else:
            role_label = "Student" if existing.role == "athlete" else ("Coach" if existing.role == "coach" else "School Admin")
            raise HTTPException(status_code=400, detail=f"This email is already registered as {role_label}. Please log in instead.")

    phone_clean = (data.phone or data.whatsapp_number or "").strip()
    phone_digits = "".join(ch for ch in phone_clean if ch.isdigit())
    if not phone_clean:
        raise HTTPException(status_code=400, detail="Phone number is required for registration.")
    if len(phone_digits) < 10:
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit phone number.")

    # Check if a previous user with this phone number was scheduled for deletion
    existing_phone_user = db.query(User).filter(
        User.phone == phone_clean,
        User.deletion_scheduled_at != None
    ).first()
    if existing_phone_user:
        elapsed = datetime.utcnow() - existing_phone_user.deletion_scheduled_at
        if elapsed.total_seconds() > 7 * 86400:
            delete_user_by_id(existing_phone_user.id, db)
        elif data.purge_previous:
            db.add(ActivityLog(
                text=f"Previous account for {existing_phone_user.email} (phone {phone_clean}) permanently deleted on new signup confirmation",
                type="individual",
                school=existing_phone_user.school_name or ""
            ))
            delete_user_by_id(existing_phone_user.id, db)
        else:
            days_left = max(1, 7 - elapsed.days)
            return JSONResponse(
                status_code=409,
                content={
                    "status": "previous_account_pending_deletion",
                    "pending_previous_account": True,
                    "days_remaining": days_left,
                    "deletion_scheduled_at": existing_phone_user.deletion_scheduled_at.isoformat(),
                    "email": existing_phone_user.email,
                    "phone": phone_clean,
                    "previous_user_id": existing_phone_user.id,
                    "previous_role": existing_phone_user.role,
                    "message": f"A previous account associated with this phone number ({phone_clean}) is currently scheduled for deletion ({days_left} day(s) remaining in the 7-day retention period). Would you like to permanently delete the previous account and its data to create this new account?"
                }
            )

    selected_school = (data.school or "").strip()
    if role == "coach":
        coach_school = selected_school or "Individual / Freelance Coach"
        if coach_school == "Individual / Freelance Coach" and not (data.location or "").strip():
            raise HTTPException(status_code=400, detail="Location / region is required for individual coaches.")
        # When a coach registers selecting a school, they MUST NOT be automatically assigned/active!
        # The school admin must approve them first.
        is_school_coach = bool(selected_school and selected_school.lower() != "individual / freelance coach")
        initial_approval = "pending" if is_school_coach else "approved"
    elif role in ["admin", "superadmin"]:
        initial_approval = "approved"
    else:
        initial_approval = "approved" if (data.invite_token or data.invite_code or not selected_school) else "pending"

    # If signup is via school invite link, validate and lock early
    school_invite_record = None
    if data.invite_code and role == "athlete":
        school_invite_record = db.query(SchoolInviteLink).filter(SchoolInviteLink.code == data.invite_code.strip()).first()
        if not school_invite_record:
            raise HTTPException(status_code=400, detail="Invalid school invite link.")
        if not school_invite_record.is_active or school_invite_record.used_count > 0:
            raise HTTPException(
                status_code=400,
                detail="This invite link has already been used. Each invite link allows only 1 primary email registration with accompanying guests."
            )
        # Lock guests count strictly to (max_count - 1) - single email + accompanying guests only
        expected_guests = max(0, school_invite_record.max_count - 1)
        data.guests_count = expected_guests
        slots_needed = school_invite_record.max_count

        # Consume full capacity and deactivate so no multiple emails can register on this invite
        school_invite_record.used_count = school_invite_record.max_count
        school_invite_record.is_active = False

        # Lock school strictly to the invite link's school
        data.school = school_invite_record.school
        if getattr(school_invite_record, 'course_duration', None):
            data.course_duration = school_invite_record.course_duration
        if getattr(school_invite_record, 'start_date', None):
            data.start_date = school_invite_record.start_date
        if getattr(school_invite_record, 'session_time', None):
            data.session_time = school_invite_record.session_time
        initial_approval = "approved"
    else:
        slots_needed = 1 + (data.guests_count or 0)

    user = User(
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        password_plain=data.password,
        role=role,
        auth_provider="email",
        approval_status=initial_approval,
        is_active=True,
        name=data.name,
        phone=phone_clean
    )
    try:
        db.add(user)
        db.flush()
    except Exception as e:
        db.rollback()
        err_str = str(e).lower()
        if "unique" in err_str or "duplicate" in err_str:
            raise HTTPException(status_code=400, detail=f"This email is already registered as {role}. Please log in instead.")
        raise HTTPException(status_code=500, detail="Failed to create account. Please try again.")

    if role == "athlete":
        computed_age = calculate_age_from_dob(data.dob) if data.dob else data.age

        # Check if this signup is via an admin individual invite link
        existing_student = None
        if data.invite_token:
            existing_student = db.query(Student).filter(
                Student.invite_token == data.invite_token,
                Student.user_id == None
            ).first()

        if existing_student:
            # Link user account to the pre-created student record
            existing_student.user_id = user.id
            existing_student.email = data.email.lower()
            existing_student.dob = data.dob or existing_student.dob or ""
            existing_student.age = computed_age or existing_student.age
            existing_student.stance = data.stance or existing_student.stance or "regular"
            if data.level:
                existing_student.level = data.level
            if data.swimming_ability:
                existing_student.swimming_ability = data.swimming_ability
            if data.session_time:
                existing_student.session_time = data.session_time
            existing_student.whatsapp_number = phone_clean
            # Keep invite_token permanent so portal link in email remains permanently valid
            existing_student.last_active = "Today"
            existing_student.approval_status = "approved"
            db.add(ActivityLog(text=f"{existing_student.name} activated their student account", type="group", school=existing_student.school or ""))
        else:
            student = Student(
                user_id=user.id,
                name=data.name,
                email=data.email.lower(),
                level=data.level or "Beginner",
                bio="",
                dob=data.dob or "",
                age=computed_age,
                division=data.division,
                stance=data.stance,
                swimming_ability=data.swimming_ability or "Swimmer",
                surf_stats=json.dumps({"waves_ridden": 0, "max_speed": "0 mph", "avg_session_mins": 0}),
                performance_logs=json.dumps([]),
                image=data.image or "",
                last_active="Today",
                whatsapp_number=phone_clean,
                guests_count=data.guests_count or 0,
                course_duration=data.course_duration or "3 Days Course",
                start_date=data.start_date or "",
                end_date=(lambda sd, dur, ed: ed if ed else ((datetime.strptime(sd[:10], "%Y-%m-%d") + timedelta(days=max(1, next((int(t) for t in str(dur or "3").split() if t.isdigit()), 1)) - 1)).strftime("%Y-%m-%d") if sd and len(sd) >= 10 else ""))(data.start_date, data.course_duration or "3 Days Course", data.end_date or ""),
                session_time=data.session_time,
                reminder_preference=data.reminder_preference or "WhatsApp Text",
                reminder_sent=False,
                guests_details=json.dumps(data.guests_details or []),
                school=data.school or "",
                approval_status=initial_approval
            )
            db.add(student)
            if school_invite_record:
                rem_left = max(0, school_invite_record.max_count - school_invite_record.used_count)
                db.add(ActivityLog(text=f"{data.name} joined via School Invite Link ({slots_needed} slot(s) used, {rem_left} remaining)", type="group", school=student.school))
            elif student.school:
                db.add(ActivityLog(text=f"{data.name} signed up for {data.course_duration or '3 Days Course'}", type="group", school=student.school))
    elif role == "coach":
        coach_school = (data.school or "").strip() or "Individual / Freelance Coach"
        coach_location = (data.location or "").strip()
        if coach_school and coach_school != "Individual / Freelance Coach":
            school_record = db.query(School).filter(func.lower(School.name) == coach_school.lower().strip()).first()
            if school_record:
                parts = [p for p in [school_record.city, school_record.country] if p]
                if parts:
                    coach_location = ", ".join(parts)
        if not coach_location:
            coach_location = "North Shore, Oahu"

        coach_phone = phone_clean

        # Parse coach certifications (do NOT hardcode mock/default certificates)
        raw_certs = getattr(data, 'certifications', None)
        saved_certs = []
        if isinstance(raw_certs, list):
            saved_certs = [str(c).strip() for c in raw_certs if str(c).strip()]
        elif isinstance(raw_certs, str) and raw_certs.strip():
            saved_certs = [c.strip() for c in raw_certs.split(',') if c.strip()]

        # Parse coach languages
        raw_langs = getattr(data, 'languages', None)
        saved_langs = []
        if isinstance(raw_langs, list):
            saved_langs = [str(l).strip() for l in raw_langs if str(l).strip()]
        elif isinstance(raw_langs, str) and raw_langs.strip():
            saved_langs = [l.strip() for l in raw_langs.split(',') if l.strip()]

        # Coach Bio (do NOT hardcode mock text)
        coach_bio = (getattr(data, 'bio', '') or '').strip()

        # Parse coach DOB, age and gender
        coach_dob = (getattr(data, 'dob', '') or '').strip()
        coach_age = getattr(data, 'age', None)
        if coach_dob:
            try:
                b_date = datetime.strptime(coach_dob[:10], '%Y-%m-%d')
                today = datetime.today()
                coach_age = today.year - b_date.year - ((today.month, today.day) < (b_date.month, b_date.day))
            except Exception:
                pass
        if not coach_age or coach_age <= 0:
            coach_age = None

        coach_gender = (getattr(data, 'gender', 'Male') or 'Male').strip()

        instructor = Instructor(
            user_id=user.id,
            name=data.name,
            email=email_clean,
            phone=coach_phone,
            dob=coach_dob,
            age=coach_age,
            gender=coach_gender,
            fitness_level="Advanced",
            experience="3 Years",
            certifications=json.dumps(saved_certs),
            languages=json.dumps(saved_langs) if saved_langs else json.dumps(["English"]),
            image=data.image or "",
            bio=coach_bio,
            specializations=json.dumps(data.specializations or ["S&C", "Video Analysis"]),
            rates=data.rates or "$75 / hr",
            location=coach_location,
            school=coach_school,
            approval_status=initial_approval,
            is_active=False if initial_approval == "pending" else True,
            reviews=json.dumps([])
        )
        db.add(instructor)
        if initial_approval == "pending":
            db.add(ActivityLog(text=f"New coach {data.name} applied to join {coach_school} (Pending Approval)", type="individual", school=coach_school))
        else:
            db.add(ActivityLog(text=f"New coach {data.name} joined the academy", type="individual", school=instructor.school or "Individual / Freelance Coach"))
    elif role == "admin":
        requested_school = (data.school or "").strip()
        requested_location = (getattr(data, "school_location", None) or getattr(data, "location", None) or "").strip()
        existing_school = db.query(School).filter(func.lower(School.email) == data.email.lower()).first()
        if not existing_school:
            school_name = requested_school if requested_school else f"{data.name}'s Surf School"
            school_city = requested_location if requested_location else ""
            new_sch = School(
                name=school_name,
                owner=data.name,
                email=data.email.lower(),
                phone=phone_clean,
                country="",
                city=school_city,
                instructor_count="5-15",
                website=""
            )
            db.add(new_sch)
            db.flush()
            user.school_name = new_sch.name
            user.school_id = new_sch.id
            user.name = data.name
        else:
            if requested_school:
                existing_school.name = requested_school
            if requested_location:
                existing_school.city = requested_location
            existing_school.owner = data.name
            if phone_clean:
                existing_school.phone = phone_clean
            user.school_name = existing_school.name
            user.school_id = existing_school.id
            user.name = data.name
        created_sch_name = user.school_name or (existing_school.name if existing_school else f"{data.name}'s Surf School")
        db.add(ActivityLog(text=f"School Admin account created for {data.name}", type="individual", school=created_sch_name))

    db.commit()
    db.refresh(user)

    # Resolve student_id for token response
    if role == "athlete":
        linked_student = db.query(Student).filter(Student.user_id == user.id).first()
        if linked_student:
            user._resolved_student_id = linked_student.id

    # Send Welcome Email via AquaticX SMTP
    try:
        import secrets as _secrets
        app_base_url = get_app_base_url(request)
        # Determine portal link based on role
        portal_link = f"{app_base_url}/auth"
        portal_btn_label = "🏄 Open Your Portal →"
        if role == "athlete":
            linked_student_for_email = db.query(Student).filter(Student.user_id == user.id).first()
            if linked_student_for_email:
                if not linked_student_for_email.invite_token:
                    linked_student_for_email.invite_token = _secrets.token_urlsafe(32)
                linked_student_for_email.first_login_mail_sent = True
                db.commit()
                portal_link = f"{app_base_url}/student-portal?token={linked_student_for_email.invite_token}"
                portal_btn_label = "🏄 Open My Profile Directly →"
            else:
                portal_link = f"{app_base_url}/student-portal"
                portal_btn_label = "🏄 Open Your Student Portal →"
        elif role == "coach":
            linked_coach = db.query(Instructor).filter(Instructor.user_id == user.id).first()
            if linked_coach:
                portal_link = f"{app_base_url}/coach-portal?code={getattr(linked_coach, 'unique_code', None) or linked_coach.id}"
            else:
                portal_link = f"{app_base_url}/coach-portal"
            portal_btn_label = "🏄 Open Your Coach Portal →"
        elif role == "admin":
            portal_link = f"{app_base_url}/dashboard"
            portal_btn_label = "🏄 Open Your Dashboard →"

        welcome_html = f"""
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; background: #F8FAFC; color: #0F172A; border-radius: 12px; max-width: 540px; margin: auto; border: 1px solid #E2E8F0;">
            <div style="margin-bottom: 16px;">
                <h2 style="color: #0D9488; margin: 0; font-size: 20px;">athnexlive</h2>
                <p style="color: #64748B; font-size: 13px; margin: 4px 0 0 0;">Athlete &amp; Operations Platform</p>
            </div>
            <p style="font-size: 14px; line-height: 1.6; color: #334155;">
                Hi {data.name},
            </p>
            <p style="font-size: 14px; line-height: 1.6; color: #334155;">
                Your account has been registered for the <strong>{data.course_duration or 'Surf Training'}</strong> program.
            </p>
            <ul style="font-size: 13px; color: #475569; padding-left: 20px; line-height: 1.8;">
                <li><strong>Role:</strong> {role.capitalize()}</li>
                <li><strong>Group Size:</strong> {data.guests_count or 1} Surfer(s)</li>
            </ul>
            {f'<p style="font-size: 13.5px; color: #334155; line-height: 1.5; margin: 12px 0 0 0;">Save this email to access your surf profile, sessions, coach feedback, and achievements anytime using the button below.</p>' if role == 'athlete' else ''}
            <div style="margin: 22px 0;">
                <a href="{portal_link}" style="background: #0D9488; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px; display: inline-block;">
                    {portal_btn_label}
                </a>
            </div>
            <p style="font-size: 12px; color: #64748B; word-break: break-all; margin: 0 0 8px 0;">
                Link: <a href="{portal_link}" style="color: #0D9488;">{portal_link}</a>
            </p>
            <p style="font-size: 11px; color: #94A3B8; margin-top: 16px;">
                athnexlive • AquaticX Sports
            </p>
        </div>
        """
        send_smtp_email(data.email, "Welcome to athnexlive", welcome_html)
    except Exception as e:
        print(f"Welcome email error: {e}")

    token = generate_token({"user_id": user.id, "email": user.email, "role": user.role})
    return {
        "token": token,
        "user": make_user_response(user, db)
    }


class EmailTestRequest(BaseModel):
    to_email: str
    subject: Optional[str] = "🏄 athnexlive SMTP Test"
    message: Optional[str] = "Hello from athnexlive SMTP!"

@app.post("/api/email/test")
def test_email_endpoint(data: EmailTestRequest):
    html_body = f"""
    <div style="font-family: Arial, sans-serif; padding: 20px; background: #0f172a; color: #fff; border-radius: 12px;">
        <h2 style="color: #00F2FE;">athnexlive Email Connection Live 🚀</h2>
        <p>{data.message}</p>
        <p style="color: #94a3b8; font-size: 12px;">Delivered via AWS SES (Sender: {SMTP_EMAIL}) with high-throughput cloud infrastructure.</p>
    </div>
    """
    success = send_smtp_email(data.to_email, data.subject, html_body)
    if success:
        return {"status": "success", "message": f"Email successfully delivered to {data.to_email}"}
    else:
        raise HTTPException(status_code=500, detail="Failed to deliver email. Check SMTP credentials.")


class SendOtpRequest(BaseModel):
    email: str
    purpose: Optional[str] = "login"
    role: Optional[str] = "athlete"
    purge_previous: Optional[bool] = False

class PurgePendingAccountRequest(BaseModel):
    email: str

@app.post("/api/auth/purge-pending-account")
def purge_pending_account(data: PurgePendingAccountRequest, db: OrmSession = Depends(get_db)):
    clean_email = data.email.lower().strip()
    users = db.query(User).filter(func.lower(User.email) == clean_email).all()
    deleted_count = 0
    for u in users:
        if getattr(u, "deletion_scheduled_at", None):
            delete_user_by_id(u.id, db)
            deleted_count += 1
    return {"status": "success", "message": f"Purged {deleted_count} pending deletion account(s)."}

class VerifyOtpRequest(BaseModel):
    email: str
    otp: str
    purpose: Optional[str] = "login"
    role: Optional[str] = "athlete"
    name: Optional[str] = ""

@app.post("/api/auth/send-otp")
def send_otp_endpoint(data: SendOtpRequest, db: OrmSession = Depends(get_db)):
    email = data.email.lower().strip()
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    # If purpose is signup, check if email is already registered before sending OTP
    if data.purpose == "signup":
        requested_role = (data.role or "athlete").lower().strip()
        existing = db.query(User).filter(
            func.lower(User.email) == email,
            User.role == requested_role
        ).first()

        # If no user matches the requested role, check all roles
        if not existing:
            existing = db.query(User).filter(
                func.lower(User.email) == email
            ).first()

        if existing:
            # Check if this account is currently scheduled for deletion (7-day window)
            if getattr(existing, "deletion_scheduled_at", None):
                elapsed = datetime.utcnow() - existing.deletion_scheduled_at
                if elapsed.total_seconds() > 7 * 86400:
                    # 7-day retention grace period expired -> purge immediately
                    delete_user_by_id(existing.id, db)
                    existing = None
                elif data.purge_previous:
                    # User confirmed in notification modal to purge old account and create new!
                    delete_user_by_id(existing.id, db)
                    existing = None
                else:
                    # DO NOT SEND OTP YET! Notify the user first!
                    days_left = max(1, 7 - elapsed.days)
                    return JSONResponse(
                        status_code=409,
                        content={
                            "status": "previous_account_pending_deletion",
                            "pending_previous_account": True,
                            "days_remaining": days_left,
                            "deletion_scheduled_at": existing.deletion_scheduled_at.isoformat(),
                            "email": existing.email,
                            "name": existing.name or existing.email,
                            "role": existing.role,
                            "message": f"An account associated with {existing.email} is scheduled for deletion with {days_left} day(s) left in the retention window."
                        }
                    )

            # If role is athlete (Student), check if student profile actually exists in students table
            if existing and existing.role == "athlete":
                student_exists = db.query(Student).filter(
                    or_(
                        Student.user_id == existing.id,
                        func.lower(Student.email) == email
                    )
                ).first()
                if not student_exists:
                    # Student was already deleted from database! Auto-remove orphaned user and allow signup
                    try:
                        db.delete(existing)
                        db.commit()
                    except Exception:
                        db.rollback()
                else:
                    raise HTTPException(
                        status_code=400,
                        detail="This email address is already registered as Student. Please log in instead."
                    )
            elif existing and requested_role == existing.role:
                role_display = "Coach" if existing.role == "coach" else "School Admin"
                raise HTTPException(
                    status_code=400,
                    detail=f"This email address is already registered as {role_display}. Please log in instead."
                )
    
    # Invalidate previous unused OTPs
    try:
        db.query(OtpToken).filter(OtpToken.email == email, OtpToken.used == 0).update({"used": 1})
        db.commit()
    except Exception:
        db.rollback()

    import random
    from datetime import timedelta
    otp = str(random.randint(100000, 999999))
    expires_at = datetime.utcnow() + timedelta(minutes=10)

    db.add(OtpToken(email=email, otp=otp, expires_at=expires_at, used=0))
    db.commit()

    html = f"""
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; background: #0F172A; color: #F8FAFC; border-radius: 16px; max-width: 480px; margin: auto;">
        <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #00F2FE; margin: 0; font-size: 24px;">🏄 athnexlive</h1>
            <p style="color: #94A3B8; font-size: 13px; margin: 4px 0 0 0;">Authentication Code</p>
        </div>
        <div style="background: rgba(255,255,255,0.05); padding: 20px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); text-align: center;">
            <p style="font-size: 14px; color: #CBD5E1; margin: 0 0 12px 0;">Use the following verification code to log in to your account:</p>
            <div style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #00F2FE; margin: 16px 0; padding: 14px; background: rgba(0, 242, 254, 0.08); border-radius: 8px; display: inline-block;">
                {otp}
            </div>
            <p style="font-size: 12px; color: #94A3B8; margin: 12px 0 0 0;">Valid for 10 minutes. Please do not share this code.</p>
        </div>
        <p style="font-size: 11px; color: #64748B; text-align: center; margin-top: 20px;">
            Sent via athnexlive Cloud SMTP
        </p>
    </div>
    """
    sent = send_smtp_email(email, f"🔑 {otp} is your athnexlive Login Verification Code", html)
    if not sent:
        print(f"\n[ERROR] Email delivery failed for {email}.\n")
        raise HTTPException(status_code=500, detail="Failed to deliver verification code email. Please check your email address.")

    return {"status": "success", "message": f"Verification code sent to {email}"}


class VerifyOtpRequest(BaseModel):
    email: str
    otp: str
    purpose: Optional[str] = "login"
    role: Optional[str] = "athlete"
    name: Optional[str] = ""

@app.post("/api/auth/verify-otp")
def verify_otp_endpoint(data: VerifyOtpRequest, db: OrmSession = Depends(get_db)):
    email = data.email.lower().strip()
    otp = data.otp.strip()

    token_record = db.query(OtpToken).filter(
        OtpToken.email == email,
        OtpToken.otp == otp,
        OtpToken.used == 0,
        OtpToken.expires_at > datetime.utcnow()
    ).first()

    if not token_record:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    token_record.used = 1
    db.commit()

    # If purpose is signup/verification, simply confirm verified without signing in
    if data.purpose == "signup":
        return {"status": "verified", "message": "Email verified successfully!"}

    # If purpose is login, find or create user
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            password_hash=hash_password(f"otp_{otp}_{time.time()}"),
            password_plain="",
            role=data.role or "athlete",
            auth_provider="email_otp"
        )
        db.add(user)
        db.flush()

        student = Student(
            user_id=user.id,
            name=data.name or email.split("@")[0].replace(".", " ").title(),
            email=email,
            level="Beginner",
            bio="",
            dob="",
            age=24,
            division="Men's Open",
            stance="regular",
            surf_stats=json.dumps({"waves_ridden": 0, "max_speed": "0 mph", "avg_session_mins": 0}),
            performance_logs=json.dumps([]),
            image="",
            last_active="Today",
            whatsapp_number="",
            guests_count=0,
            course_duration="3 Days Course",
            start_date=datetime.now().strftime("%Y-%m-%d"),
            end_date="",
            session_time=None,
            reminder_preference="WhatsApp Text",
            reminder_sent=False,
            guests_details=json.dumps([])
        )
        db.add(student)
        db.commit()
        db.refresh(user)

    token = generate_token({"user_id": user.id, "email": user.email, "role": user.role})
    return {
        "token": token,
        "user": make_user_response(user)
    }


class ResetPasswordRequest(BaseModel):
    email: str
    otp: str
    new_password: str

@app.post("/api/auth/reset-password")
def reset_password_endpoint(data: ResetPasswordRequest, db: OrmSession = Depends(get_db)):
    email = data.email.lower().strip()
    otp = data.otp.strip()

    token_record = db.query(OtpToken).filter(
        OtpToken.email == email,
        OtpToken.otp == otp,
        OtpToken.used == 0,
        OtpToken.expires_at > datetime.utcnow()
    ).first()

    if not token_record:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP code")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User account not found")

    token_record.used = 1
    user.password_hash = hash_password(data.new_password)
    user.password_plain = data.new_password
    db.commit()

    token = generate_token({"user_id": user.id, "email": user.email, "role": user.role})
    return {
        "status": "success",
        "message": "Password updated successfully!",
        "token": token,
        "user": make_user_response(user)
    }


@app.post("/api/auth/login")
def auth_login(data: UserLogin, db: OrmSession = Depends(get_db)):
    email_clean = data.email.lower().strip()
    query = db.query(User).filter(func.lower(User.email) == email_clean)
    if data.role:
        query = query.filter(User.role == data.role.lower().strip())
    candidates = query.all()
    if not candidates:
        raise HTTPException(status_code=400, detail="Invalid email or password")
    
    # Check password against candidate role accounts for this email
    matched_user = None
    for u in candidates:
        valid = False
        if u.password_hash and verify_password(data.password, u.password_hash):
            valid = True
        elif u.password_plain and u.password_plain == data.password:
            valid = True
        if valid:
            matched_user = u
            break

    if not matched_user:
        raise HTTPException(status_code=400, detail="Invalid email or password")

    # Check if account is scheduled for deletion (7-day grace period)
    if getattr(matched_user, "deletion_scheduled_at", None):
        elapsed = datetime.utcnow() - matched_user.deletion_scheduled_at
        if elapsed.total_seconds() > 7 * 86400:
            # 7-day grace period has expired -> hard delete account and cascade
            delete_user_by_id(matched_user.id, db)
            raise HTTPException(
                status_code=403,
                detail="Your account's 7-day retention grace period has expired and the account has been permanently deleted."
            )
        
        # User is within the 7-day retention window
        if data.restore:
            # User confirmed to retain and restore the account!
            matched_user.deletion_scheduled_at = None
            matched_user.is_active = True
            if matched_user.role == "admin" and matched_user.email:
                sch = db.query(School).filter(func.lower(School.email) == matched_user.email.lower()).first()
                if sch:
                    sch.is_active = True
            db.add(ActivityLog(
                text=f"Account successfully retained and restored for {matched_user.email}",
                type="individual",
                school=matched_user.school_name or ""
            ))
            db.commit()
            db.refresh(matched_user)
        else:
            days_left = max(1, 7 - elapsed.days)
            return {
                "status": "pending_deletion",
                "pending_deletion": True,
                "days_remaining": days_left,
                "deletion_scheduled_at": matched_user.deletion_scheduled_at.isoformat(),
                "email": matched_user.email,
                "user_id": matched_user.id,
                "name": matched_user.name,
                "role": matched_user.role,
                "message": f"Your account is scheduled for deletion. You have {days_left} day(s) left to retain and restore your account along with all your data."
            }

    if matched_user.is_active is False:
        user_approval = getattr(matched_user, "approval_status", "")
        if matched_user.role == "coach" and user_approval == "pending":
            # Allow coach to log in; inside their portal/profile it will show 'Pending School Approval'
            matched_user.is_active = True
            db.commit()
        elif user_approval == "rejected":
            raise HTTPException(status_code=403, detail="Registration Rejected: Your join request was rejected by the School Admin.")
        else:
            raise HTTPException(status_code=403, detail="Your account has been deactivated by Super Admin. Please contact support.")

    if matched_user.role == "admin" and matched_user.email:
        sch = db.query(School).filter(func.lower(School.email) == matched_user.email.lower()).first()
        if sch and sch.is_active is False:
            raise HTTPException(status_code=403, detail="This school account has been deactivated by Super Admin. Login and actions are disabled.")

    token_payload = {
        "user_id": matched_user.id,
        "email": matched_user.email,
        "role": matched_user.role,
        "guest_role": getattr(matched_user, "guest_role", None) if matched_user.role == "guest_admin" else None
    }
    token = generate_token(token_payload)
    return {
        "token": token,
        "user": make_user_response(matched_user, db)
    }


@app.post("/api/auth/sso")
def auth_sso(data: SSOLogin, db: OrmSession = Depends(get_db)):
    user = db.query(User).filter(
        (User.email == data.email.lower()) | 
        ((User.auth_provider == data.provider) & (User.social_id == data.social_id))
    ).first()
    
    if user and getattr(user, "deletion_scheduled_at", None):
        elapsed = datetime.utcnow() - user.deletion_scheduled_at
        if elapsed.total_seconds() > 7 * 86400:
            delete_user_by_id(user.id, db)
            raise HTTPException(
                status_code=403,
                detail="Your account's 7-day retention grace period has expired and the account has been permanently deleted."
            )
        # Restore SSO user
        user.deletion_scheduled_at = None
        user.is_active = True
        db.commit()
        db.refresh(user)


    if not user:
        role = (data.role or "athlete").lower()
        if role not in ["athlete", "coach", "admin"]:
            role = "athlete"

        user = User(
            email=data.email.lower(),
            role=role,
            auth_provider=data.provider,
            social_id=data.social_id
        )
        db.add(user)
        db.flush()

        user_img = data.image or ""

        if role == "athlete":
            student = Student(
                user_id=user.id,
                name=data.name,
                email=data.email.lower(),
                level="Beginner",
                bio="Google Verified Surfer",
                age=24,
                division="Men's Open",
                stance="regular",
                surf_stats=json.dumps({"waves_ridden": 0, "max_speed": "0 mph", "avg_session_mins": 0}),
                performance_logs=json.dumps([]),
                image=data.image or "",
                last_active="Today"
            )
            db.add(student)
        elif role == "coach":
            instructor = Instructor(
                user_id=user.id,
                name=data.name,
                age=28,
                gender="Male",
                fitness_level="Advanced",
                experience="2 Years",
                certifications=json.dumps([]),
                image=data.image or "",
                bio="SSO Coach profile",
                specializations=json.dumps([]),
                rates="$60 / hr",
                location="Gold Coast, AUS",
                reviews=json.dumps([])
            )
            db.add(instructor)

        db.commit()
        db.refresh(user)

    token = generate_token({"user_id": user.id, "email": user.email, "role": user.role})
    return {
        "token": token,
        "user": make_user_response(user)
    }


@app.get("/api/auth/me")
def auth_me(current_user: User = Depends(get_current_user)):
    return make_user_response(current_user)


@app.put("/api/students/{student_id}")
def update_student(student_id: int, data: StudentUpdate, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    old_name = (student.name or "").strip()
    old_guests_list = []
    try:
        if student.guests_details:
            parsed_old_g = json.loads(student.guests_details) if isinstance(student.guests_details, str) else student.guests_details
            if isinstance(parsed_old_g, list):
                old_guests_list = parsed_old_g
    except Exception:
        old_guests_list = []

    if data.name is not None:
        student.name = data.name
    if data.level is not None:
        student.level = data.level
        lvl_key = (data.level or "").lower().strip()
        badge_name = LEVEL_TO_BADGE_MAP.get(lvl_key, "WHITE")
        rank = BADGE_ORDER.index(badge_name) + 1 if badge_name in BADGE_ORDER else 1
        db.query(Badge).filter(Badge.student_id == student.id).delete()
        for b_name in BADGE_ORDER[:rank]:
            db.add(Badge(student_id=student.id, badge_level=b_name))
    if data.bio is not None:
        student.bio = data.bio
    if data.stance is not None:
        student.stance = data.stance
    if data.dob is not None:
        student.dob = data.dob
        student.age = calculate_age_from_dob(data.dob) or data.age
    elif data.age is not None:
        student.age = data.age
    if data.division is not None:
        student.division = data.division
    if data.gender is not None:
        student.gender = data.gender
    if data.surf_stats is not None:
        student.surf_stats = json.dumps(data.surf_stats)
    if data.performance_logs is not None:
        student.performance_logs = json.dumps(data.performance_logs)
    if data.whatsapp_number is not None:
        student.whatsapp_number = data.whatsapp_number
    if data.guests_count is not None:
        student.guests_count = data.guests_count
    if data.course_duration is not None:
        student.course_duration = data.course_duration
    if data.start_date is not None:
        student.start_date = data.start_date
    if data.end_date is not None:
        student.end_date = data.end_date
    if data.session_time is not None:
        student.session_time = data.session_time
    if data.swimming_ability is not None:
        student.swimming_ability = data.swimming_ability
    if data.reminder_preference is not None:
        student.reminder_preference = data.reminder_preference
    if data.reminder_sent is not None:
        student.reminder_sent = data.reminder_sent
    if data.guests_details is not None:
        student.guests_details = json.dumps(data.guests_details)
    if data.image is not None:
        student.image = data.image
    if data.instructor_id is not None:
        if data.instructor_id <= 0:
            student.instructor_id = None
        else:
            student.instructor_id = data.instructor_id
    if data.school is not None:
        student.school = data.school
    if data.approval_status is not None:
        student.approval_status = data.approval_status

    new_name = (student.name or "").strip()
    if old_name and new_name and old_name.lower() != new_name.lower():
        old_guest_names = {(g.get("name") or "").strip().lower() for g in old_guests_list if isinstance(g, dict)}
        new_guests_list = data.guests_details if isinstance(data.guests_details, list) else []
        new_guest_names = {(g.get("name") or "").strip().lower() for g in new_guests_list if isinstance(g, dict)}
        is_primary_guest_swap = (new_name.lower() in old_guest_names) and (old_name.lower() in new_guest_names)

        student_sessions = db.query(SurfSession).filter(SurfSession.student_id == student.id).all()
        for sess_row in student_sessions:
            sess_row.student_name = new_name
            if is_primary_guest_swap:
                g_val = (sess_row.guest_name or "").strip()
                if g_val.lower() == new_name.lower():
                    sess_row.guest_name = ""
                elif not g_val or g_val.lower() == old_name.lower():
                    sess_row.guest_name = old_name

    if data.start_date is not None or data.session_time is not None:
        if student.email and student.email.strip():
            bk_q = db.query(PublicBooking).filter(
                or_(
                    PublicBooking.student_id == student.id,
                    func.lower(PublicBooking.customer_email) == student.email.strip().lower(),
                )
            )
        else:
            bk_q = db.query(PublicBooking).filter(PublicBooking.student_id == student.id)
        linked_bks = bk_q.filter(func.lower(PublicBooking.status) != "cancelled").all()
        for bk in linked_bks:
            if data.start_date is not None and student.start_date:
                bk.date_str = str(student.start_date).strip()
            if data.session_time is not None and student.session_time:
                bk.time_str = str(student.session_time).strip()

    db.commit()
    db.refresh(student)
    res_dict = student_to_dict(student)
    if student.invite_token:
        res_dict["invite_token"] = student.invite_token
    return res_dict


class JoinSchoolRequest(BaseModel):
    school: str


@app.post("/api/students/{student_id}/join-school")
def student_join_school(student_id: int, data: JoinSchoolRequest, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.school = data.school.strip()
    student.approval_status = "pending"
    db.commit()
    db.refresh(student)
    if student.school:
        db.add(ActivityLog(text=f"{student.name} requested to join {student.school}", type="group", school=student.school))
        db.commit()
    return {"status": "success", "school": student.school, "approval_status": "pending"}


@app.post("/api/students/{student_id}/leave-school")
def student_leave_school(student_id: int, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.school = ""
    student.approval_status = "approved"
    db.commit()
    db.refresh(student)
    return {"status": "success", "school": "", "approval_status": "approved"}


class FirstLoginMailRequest(BaseModel):
    app_base_url: Optional[str] = None


@app.post("/api/students/{student_id}/send-first-login-mail")
def send_student_first_login_mail(student_id: int, request: Request, data: Optional[FirstLoginMailRequest] = None, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if not student.email or not student.email.strip():
        return {"status": "skipped", "reason": "no_email"}
    if getattr(student, "first_login_mail_sent", False):
        return {"status": "skipped", "reason": "already_sent"}

    if not student.invite_token:
        import secrets
        student.invite_token = secrets.token_urlsafe(24)

    student.first_login_mail_sent = True
    db.commit()
    db.refresh(student)

    base_url = ((data.app_base_url if data else None) or request.headers.get("origin") or "https://athnexlive.com").rstrip("/")
    magic_link = f"{base_url}/student-portal?token={student.invite_token}"
    clean_email = student.email.strip().lower()
    student_name = student.name or "Surfer"
    school_name = student.school or "Athnex Live"

    html_body = f"""
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; background: #F8FAFC; color: #0F172A; border-radius: 12px; max-width: 540px; margin: auto; border: 1px solid #E2E8F0;">
        <div style="margin-bottom: 16px;">
            <h2 style="color: #0D9488; margin: 0; font-size: 20px;">{school_name}</h2>
            <p style="color: #64748B; font-size: 13px; margin: 4px 0 0 0;">Student Profile Access</p>
        </div>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Hi {student_name},
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Your athlete profile at <strong>{school_name}</strong> is ready. You can use the link below anytime to view your surf sessions, coach feedback, and achievements directly.
        </p>
        <div style="margin: 22px 0;">
            <a href="{magic_link}" style="background: #0D9488; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px; display: inline-block;">
                Open My Profile
            </a>
        </div>
        <p style="font-size: 12px; color: #64748B; word-break: break-all; margin: 0 0 8px 0;">
            Link: <a href="{magic_link}" style="color: #0D9488;">{magic_link}</a>
        </p>
        <p style="font-size: 11px; color: #94A3B8; margin-top: 16px;">
            {school_name} • athnexlive
        </p>
    </div>
    """

    def _bg_send():
        try:
            send_smtp_email(clean_email, f"Your {school_name} Profile Access Link", html_body)
        except Exception as mail_err:
            print(f"[FirstLoginMail] Failed for {clean_email}: {mail_err}")

    threading.Thread(target=_bg_send, daemon=True).start()
    return {"status": "sent", "email": clean_email}
    return {"status": "success", "school": "", "approval_status": "approved"}


# ─── Logs Routes ──────────────────────────────────────────────────────────────

@app.get("/api/students/{student_id}/logs/nutrition")
def get_nutrition_logs(student_id: int, db: OrmSession = Depends(get_db)):
    logs = db.query(NutritionLog).filter(NutritionLog.student_id == student_id).order_by(NutritionLog.id.desc()).all()
    return [{
        "id": l.id,
        "date": l.date,
        "calories": l.calories,
        "hydration_liters": l.hydration_liters,
        "protein_g": l.protein_g,
        "carbs_g": l.carbs_g,
        "fats_g": l.fats_g,
        "meal_timing": l.meal_timing
    } for l in logs]


@app.post("/api/students/{student_id}/logs/nutrition")
def create_nutrition_log(student_id: int, data: NutritionLogCreate, db: OrmSession = Depends(get_db)):
    log = NutritionLog(
        student_id=student_id,
        date=data.date,
        calories=data.calories,
        hydration_liters=data.hydration_liters,
        protein_g=data.protein_g,
        carbs_g=data.carbs_g,
        fats_g=data.fats_g,
        meal_timing=data.meal_timing or ""
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {"message": "Success", "id": log.id}


@app.get("/api/students/{student_id}/logs/sc")
def get_sc_logs(student_id: int, db: OrmSession = Depends(get_db)):
    logs = db.query(SCLog).filter(SCLog.student_id == student_id).order_by(SCLog.id.desc()).all()
    return [{
        "id": l.id,
        "date": l.date,
        "workout_details": l.workout_details,
        "mobility_notes": l.mobility_notes,
        "sleep_score": l.sleep_score,
        "recovery_score": l.recovery_score,
        "injury_notes": l.injury_notes
    } for l in logs]


@app.post("/api/students/{student_id}/logs/sc")
def create_sc_log(student_id: int, data: SCLogCreate, db: OrmSession = Depends(get_db)):
    log = SCLog(
        student_id=student_id,
        date=data.date,
        workout_details=data.workout_details,
        mobility_notes=data.mobility_notes or "",
        sleep_score=data.sleep_score,
        recovery_score=data.recovery_score,
        injury_notes=data.injury_notes or ""
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {"message": "Success", "id": log.id}


@app.get("/api/students/{student_id}/logs/technical")
def get_technical_logs(student_id: int, db: OrmSession = Depends(get_db)):
    logs = db.query(TechnicalLog).filter(TechnicalLog.student_id == student_id).order_by(TechnicalLog.id.desc()).all()
    return [{
        "id": l.id,
        "date": l.date,
        "session_notes": l.session_notes,
        "wave_count": l.wave_count,
        "board_setup": l.board_setup,
        "wave_type": l.wave_type,
        "video_url": l.video_url
    } for l in logs]


@app.post("/api/students/{student_id}/logs/technical")
def create_technical_log(student_id: int, data: TechnicalLogCreate, db: OrmSession = Depends(get_db)):
    log = TechnicalLog(
        student_id=student_id,
        date=data.date,
        session_notes=data.session_notes,
        wave_count=data.wave_count,
        board_setup=data.board_setup or "",
        wave_type=data.wave_type or "",
        video_url=data.video_url or ""
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {"message": "Success", "id": log.id}


@app.get("/api/students/{student_id}/logs/mental")
def get_mental_logs(student_id: int, db: OrmSession = Depends(get_db)):
    logs = db.query(MentalLog).filter(MentalLog.student_id == student_id).order_by(MentalLog.id.desc()).all()
    return [{
        "id": l.id,
        "date": l.date,
        "pre_heat_anxiety": l.pre_heat_anxiety,
        "focus_level": l.focus_level,
        "reflection_notes": l.reflection_notes
    } for l in logs]


@app.post("/api/students/{student_id}/logs/mental")
def create_mental_log(student_id: int, data: MentalLogCreate, db: OrmSession = Depends(get_db)):
    log = MentalLog(
        student_id=student_id,
        date=data.date,
        pre_heat_anxiety=data.pre_heat_anxiety,
        focus_level=data.focus_level,
        reflection_notes=data.reflection_notes or ""
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {"message": "Success", "id": log.id}


@app.get("/api/students/{student_id}/logs/summary")
def get_logs_summary(student_id: int, db: OrmSession = Depends(get_db)):
    # Nutrition averages
    nut_logs = db.query(NutritionLog).filter(NutritionLog.student_id == student_id).all()
    avg_calories = sum(n.calories for n in nut_logs) / len(nut_logs) if nut_logs else 0
    avg_hydration = sum(n.hydration_liters for n in nut_logs) / len(nut_logs) if nut_logs else 0.0

    # S&C averages
    sc_logs = db.query(SCLog).filter(SCLog.student_id == student_id).all()
    avg_sleep = sum(s.sleep_score for s in sc_logs) / len(sc_logs) if sc_logs else 0
    avg_recovery = sum(s.recovery_score for s in sc_logs) / len(sc_logs) if sc_logs else 0

    # Technical sums
    tech_logs = db.query(TechnicalLog).filter(TechnicalLog.student_id == student_id).all()
    total_waves = sum(t.wave_count for t in tech_logs) if tech_logs else 0

    # Mental averages
    mental_logs = db.query(MentalLog).filter(MentalLog.student_id == student_id).all()
    avg_anxiety = sum(m.pre_heat_anxiety for m in mental_logs) / len(mental_logs) if mental_logs else 0.0
    avg_focus = sum(m.focus_level for m in mental_logs) / len(mental_logs) if mental_logs else 0.0

    return {
        "nutrition": {
            "avg_calories": round(avg_calories),
            "avg_hydration": round(avg_hydration, 1),
            "log_count": len(nut_logs)
        },
        "sc": {
            "avg_sleep": round(avg_sleep),
            "avg_recovery": round(avg_recovery),
            "log_count": len(sc_logs)
        },
        "technical": {
            "total_waves": total_waves,
            "log_count": len(tech_logs)
        },
        "mental": {
            "avg_anxiety": round(avg_anxiety, 1),
            "avg_focus": round(avg_focus, 1),
            "log_count": len(mental_logs)
        }
    }


# ─── Mock Heats Routes ────────────────────────────────────────────────────────

@app.post("/api/mock-heats")
def create_mock_heat(data: MockHeatCreate, db: OrmSession = Depends(get_db)):
    # Verify student and coach exist
    student = db.query(Student).filter(Student.id == data.student_id).first()
    coach = db.query(Instructor).filter(Instructor.id == data.coach_id).first()
    if not student or not coach:
        raise HTTPException(status_code=404, detail="Student or coach not found")
    
    # Complete any active running heats for this student first to be clean
    active_heats = db.query(MockHeat).filter(
        MockHeat.student_id == data.student_id,
        MockHeat.status == "Running"
    ).all()
    for ah in active_heats:
        ah.status = "Completed"
    
    today_str = datetime.now().strftime("%d %b %Y")
    
    # Initialize mock heat
    heat = MockHeat(
        student_id=data.student_id,
        coach_id=data.coach_id,
        date=today_str,
        duration_mins=data.duration_mins or 20,
        status="Running",
        strategy_focus=data.strategy_focus or "",
        heat_total=0.0,
        priority_status="Athlete",
        wave_progression=json.dumps([{"time": "Start", "action": "Mock Heat Initiated"}])
    )
    db.add(heat)
    db.commit()
    db.refresh(heat)
    
    # Log activity
    db.add(ActivityLog(text=f"Coach {coach.name} initiated mock heat with {student.name}", type="session", school=student.school or coach.school or ""))
    db.commit()
    
    return {"heat_id": heat.id, "message": "Mock heat started"}


@app.get("/api/mock-heats/active/{student_id}")
def get_active_mock_heat(student_id: int, db: OrmSession = Depends(get_db)):
    heat = db.query(MockHeat).filter(
        MockHeat.student_id == student_id,
        MockHeat.status == "Running"
    ).order_by(MockHeat.id.desc()).first()
    if not heat:
        return {"active": False}
    
    # Build details
    waves = db.query(MockHeatWave).filter(MockHeatWave.mock_heat_id == heat.id).order_by(MockHeatWave.wave_number.asc()).all()
    
    return {
        "active": True,
        "id": heat.id,
        "duration_mins": heat.duration_mins,
        "strategy_focus": heat.strategy_focus,
        "priority_status": heat.priority_status,
        "heat_total": heat.heat_total,
        "wave_progression": json.loads(heat.wave_progression) if heat.wave_progression else [],
        "waves": [{
            "wave_number": w.wave_number,
            "score": w.score,
            "notes": w.notes,
            "timestamp": w.timestamp
        } for w in waves]
    }


@app.post("/api/mock-heats/{heat_id}/waves")
def log_mock_heat_wave(heat_id: int, data: MockHeatWaveCreate, db: OrmSession = Depends(get_db)):
    heat = db.query(MockHeat).filter(MockHeat.id == heat_id).first()
    if not heat:
        raise HTTPException(status_code=404, detail="Mock heat not found")
    
    # Count current waves to get wave number
    wave_count = db.query(MockHeatWave).filter(MockHeatWave.mock_heat_id == heat_id).count()
    new_wave_num = wave_count + 1
    
    wave = MockHeatWave(
        mock_heat_id=heat_id,
        wave_number=new_wave_num,
        score=data.score,
        notes=data.notes or "",
        timestamp=data.timestamp or ""
    )
    db.add(wave)
    db.flush()
    
    # Recalculate heat total (sum of top 2 wave scores)
    all_waves = db.query(MockHeatWave).filter(MockHeatWave.mock_heat_id == heat_id).all()
    scores = sorted([w.score for w in all_waves], reverse=True)
    top_2_sum = sum(scores[:2]) if scores else 0.0
    heat.heat_total = round(top_2_sum, 2)
    
    # Append to progression list
    prog = json.loads(heat.wave_progression) if heat.wave_progression else []
    prog.append({
        "time": data.timestamp or f"Wave {new_wave_num}",
        "action": f"Wave {new_wave_num} Ridden — Score: {data.score}",
        "score": data.score,
        "notes": data.notes or ""
    })
    heat.wave_progression = json.dumps(prog)
    db.commit()
    
    return {
        "message": "Wave logged successfully",
        "wave_number": new_wave_num,
        "heat_total": heat.heat_total,
        "wave_progression": prog
    }


@app.post("/api/mock-heats/{heat_id}/priority")
def toggle_mock_heat_priority(heat_id: int, db: OrmSession = Depends(get_db)):
    heat = db.query(MockHeat).filter(MockHeat.id == heat_id).first()
    if not heat:
        raise HTTPException(status_code=404, detail="Mock heat not found")
    
    new_priority = "Opponent" if heat.priority_status == "Athlete" else "Athlete"
    heat.priority_status = new_priority
    
    # Log to progression
    prog = json.loads(heat.wave_progression) if heat.wave_progression else []
    prog.append({
        "time": "Priority Switch",
        "action": f"Priority switched to {new_priority}"
    })
    heat.wave_progression = json.dumps(prog)
    db.commit()
    
    return {"priority_status": new_priority, "wave_progression": prog}


@app.post("/api/mock-heats/{heat_id}/complete")
def complete_mock_heat(heat_id: int, data: MockHeatComplete, db: OrmSession = Depends(get_db)):
    heat = db.query(MockHeat).filter(MockHeat.id == heat_id).first()
    if not heat:
        raise HTTPException(status_code=404, detail="Mock heat not found")
    
    heat.status = "Completed"
    heat.strategy_execution = data.strategy_execution or ""
    
    # Log end of heat
    prog = json.loads(heat.wave_progression) if heat.wave_progression else []
    prog.append({
        "time": "00:00",
        "action": "Mock Heat Completed"
    })
    heat.wave_progression = json.dumps(prog)
    
    # Automated Data Sync: Add a summary message to Student performance logs
    student = db.query(Student).filter(Student.id == heat.student_id).first()
    if student:
        perf_logs = json.loads(student.performance_logs) if student.performance_logs else []
        summary_log = f"Mock Heat on {heat.date} — Final Score: {heat.heat_total} (Strategy: {heat.strategy_focus or 'Open'})."
        if summary_log not in perf_logs:
            perf_logs.append(summary_log)
            student.performance_logs = json.dumps(perf_logs)
            
    db.commit()
    
    return {"message": "Mock heat completed and synced to student profile"}


@app.post("/api/mock-heats/{heat_id}/analyze")
def analyze_mock_heat(heat_id: int, db: OrmSession = Depends(get_db)):
    heat = db.query(MockHeat).filter(MockHeat.id == heat_id).first()
    if not heat:
        raise HTTPException(status_code=404, detail="Mock heat not found")
    
    # Simple rule-based AI generator to evaluate strengths and weaknesses
    waves = db.query(MockHeatWave).filter(MockHeatWave.mock_heat_id == heat_id).all()
    scores = [w.score for w in waves]
    avg_score = sum(scores) / len(scores) if scores else 0.0
    
    strengths = []
    weaknesses = []
    
    # Analyze scores
    if not scores:
        strengths.append("Attempted strategy drills.")
        weaknesses.append("Did not catch any scoring waves. Improve positioning.")
    else:
        if len(scores) >= 4:
            strengths.append("High wave activity and selection frequency.")
        else:
            weaknesses.append("Low wave count. Missed opportunities in the heat window.")
            
        if any(s >= 7.5 for s in scores):
            strengths.append("Capable of generating excellent-range scores (7.5+) on select waves.")
        
        if avg_score > 6.0:
            strengths.append("High baseline scoring floor. Consistently finishing rides.")
        else:
            weaknesses.append("Average wave score is low. Work on finishing turns on the inside section.")
            
    # Analyze strategy execution
    exec_text = (heat.strategy_execution or "").lower()
    focus_text = (heat.strategy_focus or "").lower()
    
    if "priority" in focus_text:
        if "lost" in exec_text or "poor" in exec_text:
            weaknesses.append("Tactical priority errors. Gave up position too easily.")
        else:
            strengths.append("Controlled priority effectively to shut down opponent's wave selection.")
            
    if "set" in focus_text or "outside" in focus_text:
        if "waited" in exec_text or "good selection" in exec_text:
            strengths.append("Patient heat management. Waited for the best set waves.")
        else:
            weaknesses.append("Poor wave selection. Caught average backup waves instead of high-scoring sets.")
            
    # Default fallbacks if empty
    if not strengths:
        strengths = ["Solid baseline paddling speed", "Good stance adjustment under pressure"]
    if not weaknesses:
        weaknesses = ["Pop-up reaction timing on steeper drops", "Priority management in the middle of the heat"]
        
    heat.tactical_strengths = json.dumps(strengths)
    heat.tactical_weaknesses = json.dumps(weaknesses)
    db.commit()
    
    return {
        "tactical_strengths": strengths,
        "tactical_weaknesses": weaknesses,
        "coaching_advice": "Focus on S&C explosive drills to improve pop-up timing. During heats, hold priority on the peak and wait for set-wave backing rather than settling for backup waves."
    }


@app.get("/api/students/{student_id}/mock-heats")
def get_student_mock_heats(student_id: int, db: OrmSession = Depends(get_db)):
    heats = db.query(MockHeat).filter(MockHeat.student_id == student_id).order_by(MockHeat.id.desc()).all()
    
    result = []
    for h in heats:
        waves = db.query(MockHeatWave).filter(MockHeatWave.mock_heat_id == h.id).order_by(MockHeatWave.wave_number.asc()).all()
        result.append({
            "id": h.id,
            "date": h.date,
            "duration_mins": h.duration_mins,
            "status": h.status,
            "strategy_focus": h.strategy_focus,
            "strategy_execution": h.strategy_execution,
            "heat_total": h.heat_total,
            "priority_status": h.priority_status,
            "wave_progression": json.loads(h.wave_progression) if h.wave_progression else [],
            "tactical_strengths": json.loads(h.tactical_strengths) if h.tactical_strengths else [],
            "tactical_weaknesses": json.loads(h.tactical_weaknesses) if h.tactical_weaknesses else [],
            "waves": [{
                "wave_number": w.wave_number,
                "score": w.score,
                "notes": w.notes,
                "timestamp": w.timestamp
            } for w in waves]
        })
    return result


def transcode_video_variants(local_master_path: str, unique_id: str, ext: str):
    """Background task: transcode uploaded surf video into web-optimized multi-resolution streams (720p, 480p, 360p) with faststart."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        for candidate in ["/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "C:\\ffmpeg\\bin\\ffmpeg.exe"]:
            if os.path.exists(candidate):
                ffmpeg_bin = candidate
                break
    if not ffmpeg_bin:
        return

    variants = [
        ("720p", "-vf scale=-2:720 -c:v libx264 -crf 24 -preset veryfast -c:a aac -b:a 128k"),
        ("480p", "-vf scale=-2:480 -c:v libx264 -crf 26 -preset veryfast -c:a aac -b:a 96k"),
        ("360p", "-vf scale=-2:360 -c:v libx264 -crf 28 -preset veryfast -c:a aac -b:a 64k"),
    ]
    for tag, flags in variants:
        out_filename = f"{unique_id}_{tag}{ext}"
        out_path = os.path.join(UPLOAD_DIR, out_filename)
        cmd = f'"{ffmpeg_bin}" -y -i "{local_master_path}" {flags} -movflags +faststart "{out_path}"'
        try:
            subprocess.run(cmd, shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=240)
            if os.path.exists(out_path) and os.path.getsize(out_path) > 0 and S3_BUCKET_NAME:
                try:
                    s3_client.upload_file(
                        out_path,
                        S3_BUCKET_NAME,
                        out_filename,
                        ExtraArgs={"ContentType": "video/mp4"}
                    )
                except Exception as s3_err:
                    print(f"Failed uploading {tag} variant to S3: {s3_err}")
        except Exception as e:
            print(f"Transcoding error for {tag}: {e}")


@app.post("/api/upload-video")
def upload_video(file: UploadFile = File(...), background_tasks: BackgroundTasks = None):
    file_ext = os.path.splitext(file.filename)[1] or ".mp4"
    unique_id = str(uuid.uuid4())
    unique_filename = f"{unique_id}{file_ext}"
    content_type = file.content_type or "video/mp4"
    contents = file.file.read()

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    file_path = os.path.join(UPLOAD_DIR, unique_filename)
    with open(file_path, "wb") as f:
        f.write(contents)

    if S3_BUCKET_NAME:
        try:
            s3_client.put_object(
                Bucket=S3_BUCKET_NAME,
                Key=unique_filename,
                Body=contents,
                ContentType=content_type
            )
            base_url = f"https://{S3_BUCKET_NAME}.s3.{AWS_REGION}.amazonaws.com"
            video_url = f"{base_url}/{unique_filename}"
            qualities = {
                "1080p": video_url,
                "720p": f"{base_url}/{unique_id}_720p{file_ext}",
                "480p": f"{base_url}/{unique_id}_480p{file_ext}",
                "360p": f"{base_url}/{unique_id}_360p{file_ext}",
            }
            if background_tasks:
                background_tasks.add_task(transcode_video_variants, file_path, unique_id, file_ext)
            return {"video_url": video_url, "url": video_url, "qualities": qualities}
        except Exception as e:
            print(f"S3 video upload error: {e}")

    video_url = f"/uploads/{unique_filename}"
    qualities = {
        "1080p": video_url,
        "720p": f"/uploads/{unique_id}_720p{file_ext}",
        "480p": f"/uploads/{unique_id}_480p{file_ext}",
        "360p": f"/uploads/{unique_id}_360p{file_ext}",
    }
    if background_tasks:
        background_tasks.add_task(transcode_video_variants, file_path, unique_id, file_ext)
    return {"video_url": video_url, "url": video_url, "qualities": qualities}


@app.post("/api/upload")
@app.post("/api/upload-image")
def upload_image(file: UploadFile = File(...)):
    file_ext = os.path.splitext(file.filename)[1] or ".jpg"
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    content_type = file.content_type or "image/jpeg"
    contents = file.file.read()
    
    if S3_BUCKET_NAME:
        try:
            s3_client.put_object(
                Bucket=S3_BUCKET_NAME,
                Key=unique_filename,
                Body=contents,
                ContentType=content_type
            )
            image_url = f"https://{S3_BUCKET_NAME}.s3.{AWS_REGION}.amazonaws.com/{unique_filename}"
            return {"image_url": image_url, "url": image_url}
        except Exception as e:
            print(f"S3 image upload error: {e}")
            
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    file_path = os.path.join(UPLOAD_DIR, unique_filename)
    with open(file_path, "wb") as f:
        f.write(contents)
        
    image_url = f"/uploads/{unique_filename}"
    return {"image_url": image_url, "url": image_url}



# ─── Dashboard ────────────────────────────────────────────────────────────────

@app.get("/api/dashboard/stats")
def dashboard_stats(school: Optional[str] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    sch_clean = (school or "").lower().strip()
    if not sch_clean or sch_clean == "none":
        return {
            "active_instructors": 0,
            "active_students": 0,
            "enrolled_students": 0,
            "total_guests": 0,
            "sessions_this_month": 0,
            "upcoming_sessions": 0,
        }
    _assert_school_access(auth, school)
    student_q = db.query(Student)
    instructor_q = db.query(Instructor)
    session_q = db.query(SurfSession)
    
    if sch_clean not in ["all", "super admin", "superadmin", "school admin"]:
        student_q = student_q.filter(func.lower(Student.school) == sch_clean)
        instructor_q = instructor_q.filter(func.lower(Instructor.school) == sch_clean)
        session_q = session_q.join(Student, SurfSession.student_id == Student.id).filter(func.lower(Student.school) == sch_clean)

    completed_sessions = session_q.filter(SurfSession.status == "Completed").all()
    upcoming_sessions = session_q.filter(SurfSession.status == "Upcoming").all()

    def count_unique_backend_sessions(sess_list):
        unique_keys = set()
        for s in sess_list:
            if s.group_name and s.group_name.strip():
                unique_keys.add(f"GRP__{s.group_name.strip()}__{s.date}__{s.time}")
            else:
                unique_keys.add(f"SESS__{s.id}")
        return len(unique_keys)

    students = student_q.all()
    total_guests = 0
    for st in students:
        if st.guests_details:
            try:
                g_list = json.loads(st.guests_details)
                if isinstance(g_list, list):
                    total_guests += len(g_list)
            except Exception:
                pass

    return {
        "active_instructors": instructor_q.count(),
        "active_students": len(students) + total_guests,
        "enrolled_students": len(students),
        "total_guests": total_guests,
        "sessions_this_month": count_unique_backend_sessions(completed_sessions),
        "upcoming_sessions": count_unique_backend_sessions(upcoming_sessions),
    }


@app.get("/api/dashboard/sessions")
def dashboard_sessions(school: Optional[str] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    sch_clean = (school or "").lower().strip()
    if not sch_clean or sch_clean == "none":
        return []
    _assert_school_access(auth, school)
    today_str = datetime.now().strftime("%d %b %Y")
    query = db.query(SurfSession).filter(SurfSession.date == today_str)
    if sch_clean not in ["all", "super admin", "superadmin", "school admin"]:
        query = query.join(Student, SurfSession.student_id == Student.id).filter(func.lower(Student.school) == sch_clean)
    sessions = query.all()
    return [
        {
            "time": s.time,
            "instructor": s.instructor_rel.name if s.instructor_rel else "",
            "student": s.student_rel.name if s.student_rel else "",
            "school": s.student_rel.school if s.student_rel else "",
            "status": s.status,
        }
        for s in sessions
    ]


@app.get("/api/dashboard/activity")
def dashboard_activity(school: Optional[str] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    sch_clean = (school or "").lower().strip()
    if not sch_clean or sch_clean == "none":
        return []
    _assert_school_access(auth, school)
    query = db.query(ActivityLog)
    if sch_clean not in ["all", "super admin", "superadmin", "school admin"]:
        query = query.filter(func.lower(ActivityLog.school) == sch_clean)
    activities = query.order_by(ActivityLog.created_at.desc()).limit(5).all()
    result = []
    for i, a in enumerate(activities):
        delta = datetime.utcnow() - a.created_at
        mins = int(delta.total_seconds() / 60)
        if mins < 60:
            time_str = f"{mins}m ago"
        elif mins < 1440:
            time_str = f"{mins // 60}h ago"
        else:
            time_str = f"{mins // 1440}d ago"
        result.append({"id": a.id, "text": a.text, "type": a.type, "time": time_str, "school": a.school})
    return result


# ─── Instructors ──────────────────────────────────────────────────────────────

@app.get("/api/instructors")
def get_instructors(school: Optional[str] = None, date: Optional[str] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    query = db.query(Instructor)
    school_clean = (school or "").lower().strip()
    if school_clean and school_clean not in ["all", "superadmin", "super admin"]:
        _assert_school_access(auth, school)
    elif school_clean in ["all", "superadmin", "super admin"] and not auth.get("is_superadmin"):
        raise HTTPException(status_code=403, detail="Super Admin access required")

    if school_clean in ["all", "superadmin", "super admin"]:
        # Super admin ONLY — can see all instructors across all schools
        pass
    elif school_clean:
        # Scoped to a specific school — only return coaches of that school
        query = query.filter(func.lower(Instructor.school) == school_clean)
    else:
        # ❌ No school param — block to prevent full data leak
        # Only return instructors that are Individual / Freelance Coach
        query = query.filter(
            func.lower(Instructor.school) == "individual / freelance coach"
        )
    query = query.order_by(Instructor.is_head_coach.desc().nullslast(), Instructor.id.asc())
    return [instructor_to_dict(i, target_date=date) for i in query.all()]


@app.get("/api/coach-portal/{coach_ref}")
def get_coach_portal_info(coach_ref: str, db: OrmSession = Depends(get_db)):
    ref_clean = (coach_ref or "").strip()
    if ref_clean.isdigit():
        i = db.query(Instructor).filter(Instructor.id == int(ref_clean)).first()
    else:
        i = db.query(Instructor).filter(func.lower(Instructor.unique_code) == ref_clean.lower()).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")
    user_obj = i.user_rel
    if not user_obj and i.email:
        user_obj = db.query(User).filter(func.lower(User.email) == i.email.strip().lower()).first()
    has_pwd = bool(user_obj and user_obj.password_hash)
    return {
        "id": i.id,
        "unique_code": getattr(i, "unique_code", None) or f"INS-{i.id}",
        "name": i.name,
        "email": i.email or (user_obj.email if user_obj else "") or "",
        "school": i.school or "",
        "image": i.image or "",
        "is_head_coach": bool(getattr(i, "is_head_coach", False)),
        "has_password": has_pwd,
    }


@app.post("/api/coach-portal/{coach_ref}/unlock")
async def unlock_coach_portal(coach_ref: str, request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    password = (body.get("password") or "").strip()
    if not password:
        raise HTTPException(status_code=400, detail="Password is required")

    ref_clean = (coach_ref or "").strip()
    if ref_clean.isdigit():
        i = db.query(Instructor).filter(Instructor.id == int(ref_clean)).first()
    else:
        i = db.query(Instructor).filter(func.lower(Instructor.unique_code) == ref_clean.lower()).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")

    user_obj = i.user_rel
    if not user_obj and i.email:
        user_obj = db.query(User).filter(func.lower(User.email) == i.email.strip().lower()).first()
        if user_obj and not i.user_id:
            i.user_id = user_obj.id
            db.commit()

    if user_obj and user_obj.password_hash:
        if not verify_password(password, user_obj.password_hash):
            raise HTTPException(status_code=401, detail="Incorrect password. Please try again.")
    else:
        if len(password) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
        if user_obj:
            user_obj.password_hash = hash_password(password)
            user_obj.password_plain = password
        else:
            email_val = (i.email or f"coach_{i.id}@athnex.local").strip().lower()
            user_obj = User(
                name=i.name,
                email=email_val,
                password_hash=hash_password(password),
                password_plain=password,
                role="head_coach" if getattr(i, "is_head_coach", False) else "coach",
                is_head_coach=bool(getattr(i, "is_head_coach", False)),
                school_name=i.school or "",
                approval_status=i.approval_status or "approved",
                is_active=True,
            )
            db.add(user_obj)
            db.flush()
            i.user_id = user_obj.id
        db.commit()
        db.refresh(user_obj)

    portal_jwt = generate_token({
        "user_id": user_obj.id,
        "instructor_id": i.id,
        "email": (user_obj.email or i.email or "").lower().strip(),
        "role": "head_coach" if getattr(i, "is_head_coach", False) else "coach",
        "school": (i.school or "").strip(),
    })
    return {
        "token": portal_jwt,
        "user": make_user_response(user_obj, db),
        "id": i.id,
        "unique_code": getattr(i, "unique_code", None) or f"INS-{i.id}",
        "is_head_coach": bool(getattr(i, "is_head_coach", False)),
    }


from sqlalchemy import event as _sa_event
import secrets as _secrets_mod

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _assign_unique_code(connection, table_name: str, prefix: str, target):
    if getattr(target, "unique_code", None):
        return
    for _ in range(15):
        candidate = f"{prefix}-" + "".join(_secrets_mod.choice(_CODE_ALPHABET) for _ in range(6))
        row = connection.execute(
            text(f"SELECT 1 FROM {table_name} WHERE unique_code = :c"),
            {"c": candidate},
        ).first()
        if not row:
            target.unique_code = candidate
            return
    target.unique_code = f"{prefix}-{_secrets_mod.token_hex(4).upper()}"


@_sa_event.listens_for(Instructor, "before_insert")
def _instructor_before_insert(mapper, connection, target):
    _assign_unique_code(connection, "instructors", "INS", target)


@_sa_event.listens_for(Student, "before_insert")
def _student_before_insert(mapper, connection, target):
    _assign_unique_code(connection, "students", "STU", target)


@app.get("/api/instructors/{instructor_ref}")
def get_instructor(instructor_ref: str, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    ref_clean = (instructor_ref or "").strip()
    if ref_clean.isdigit():
        i = db.query(Instructor).filter(Instructor.id == int(ref_clean)).first()
    else:
        i = db.query(Instructor).filter(func.lower(Instructor.unique_code) == ref_clean.lower()).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")
    if auth.get("is_student"):
        _assert_school_access(auth, i.school)
        d = instructor_to_dict(i)
        d.pop("password_plain", None)
        d.pop("has_password", None)
        d["sessions"] = []
        return d
    if auth.get("is_coach") and auth.get("role") != "head_coach":
        is_self = (
            (auth.get("instructor_id") and int(auth["instructor_id"]) == int(i.id))
            or (auth.get("user_id") and i.user_id and int(auth["user_id"]) == int(i.user_id))
            or (auth.get("email") and i.email and auth["email"] == i.email.strip().lower())
        )
        if not is_self:
            raise HTTPException(status_code=403, detail="You can only access your own coach profile")
    else:
        _assert_school_access(auth, i.school)
    # Auto-link matching User by email if Instructor.user_id was left unlinked
    if not i.user_id and i.email:
        u_match = db.query(User).filter(func.lower(User.email) == i.email.strip().lower()).first()
        if u_match:
            i.user_id = u_match.id
            if not getattr(i, "phone", None) and getattr(u_match, "phone", None):
                i.phone = u_match.phone
            try:
                db.commit()
                db.refresh(i)
            except Exception:
                db.rollback()
    d = instructor_to_dict(i)
    if i.user_id and not d.get("has_password"):
        u_linked = db.query(User).filter(User.id == i.user_id).first()
        if u_linked:
            d["has_password"] = bool(u_linked.password_hash or u_linked.password_plain)
            if not d.get("phone") and getattr(u_linked, "phone", None):
                d["phone"] = u_linked.phone
    # Include sessions
    d["sessions"] = [
        {
            "id": s.id,
            "date": s.date,
            "time": s.time,
            "student_id": s.student_id,
            "student": s.student_rel.name if s.student_rel else "",
            "location": s.location,
            "status": s.status,
            "type": s.type,
            "image_url": getattr(s, 'image_url', '') or "",
        }
        for s in i.sessions
    ]
    # Collect unique assigned students (from direct assignment + sessions)
    # SECURITY: Only return students from the same school as this instructor
    instructor_school = (i.school or "").strip()
    assigned_students_map = {}
    direct_students = db.query(Student).filter(Student.instructor_id == i.id).all()
    for ds in direct_students:
        # Cross-school check: student's school must match instructor's school
        student_school = (ds.school or "").strip()
        if instructor_school.lower() == "individual / freelance coach":
            # Freelance coach: only show students directly assigned (no school match needed)
            assigned_students_map[ds.id] = student_to_dict(ds)
        elif student_school.lower() == instructor_school.lower():
            # School coach: only show students from the SAME school
            assigned_students_map[ds.id] = student_to_dict(ds)
    for s in i.sessions:
        if s.student_rel and s.student_rel.id not in assigned_students_map:
            sess_student_school = (s.student_rel.school or "").strip()
            if instructor_school.lower() == "individual / freelance coach":
                assigned_students_map[s.student_rel.id] = student_to_dict(s.student_rel)
            elif sess_student_school.lower() == instructor_school.lower():
                assigned_students_map[s.student_rel.id] = student_to_dict(s.student_rel)

    today_iso = date.today().strftime("%Y-%m-%d")
    today_str1 = date.today().strftime("%A, %b %d, %Y")
    today_str2 = date.today().strftime("%d %b %Y")

    active_students_map = {}
    for s in i.sessions:
        s_date = str(s.date or "").strip()
        is_today = (
            today_iso in s_date or
            today_str1.lower() in s_date.lower() or
            today_str2.lower() in s_date.lower() or
            s_date.lower() in today_str1.lower()
        )
        if is_today and s.student_rel:
            sess_student_school = (s.student_rel.school or "").strip()
            if instructor_school.lower() == "individual / freelance coach" or sess_student_school.lower() == instructor_school.lower():
                active_students_map[s.student_rel.id] = student_to_dict(s.student_rel)

    d["active_students"] = list(active_students_map.values())
    d["active_students_count"] = len(active_students_map)
    d["total_students"] = list(assigned_students_map.values())
    d["total_students_count"] = len(assigned_students_map)
    d["assigned_students"] = list(assigned_students_map.values())
    d["student_count"] = len(assigned_students_map)
    d["leaves"] = [leave_to_dict(l) for l in getattr(i, 'leaves', [])]
    return d


@app.post("/api/instructors/{instructor_id}/reviews")
def add_instructor_review(instructor_id: int, data: InstructorReviewCreate, db: OrmSession = Depends(get_db)):
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")
    
    reviewer_name = (data.student_name or "").strip()
    coach_name = (i.name or "").strip()

    # 1. Prevent coach self-review
    if reviewer_name and coach_name and reviewer_name.lower() == coach_name.lower():
        raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for themselves.")

    # 2. Check if reviewer is a student or coach
    st_match = None
    if data.student_id:
        st_match = db.query(Student).filter(Student.id == data.student_id).first()
        if not st_match:
            st_match = db.query(Student).filter(Student.user_id == data.student_id).first()

    if st_match:
        # Verified student record! Check if the linked user account is an instructor
        if st_match.user_id:
            inst_by_user = db.query(Instructor).filter(Instructor.user_id == st_match.user_id).first()
            if inst_by_user:
                if inst_by_user.id == i.id:
                    raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for themselves.")
                raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for coaches. Only students can review coaches.")
            u = db.query(User).filter(User.id == st_match.user_id).first()
            if u and u.role and u.role.lower() in ["coach", "instructor"]:
                raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for coaches. Only students can review coaches.")
    else:
        # Not a student ID. Check if it's a coach User ID
        if data.student_id:
            inst_by_uid = db.query(Instructor).filter(Instructor.user_id == data.student_id).first()
            if inst_by_uid:
                if inst_by_uid.id == i.id:
                    raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for themselves.")
                raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for coaches. Only students can review coaches.")
            u_direct = db.query(User).filter(User.id == data.student_id).first()
            if u_direct and u_direct.role and u_direct.role.lower() in ["coach", "instructor", "admin", "school"]:
                raise HTTPException(status_code=403, detail="Only students can submit reviews.")

        # If name matches coach and no student has this name, block
        if reviewer_name:
            matched_coach = db.query(Instructor).filter(func.lower(Instructor.name) == reviewer_name.lower()).first()
            student_with_name = db.query(Student).filter(func.lower(Student.name) == reviewer_name.lower()).first()
            if matched_coach and not student_with_name:
                raise HTTPException(status_code=403, detail="Coaches cannot submit reviews for coaches. Only students can review coaches.")
    
    current_reviews = []
    if i.reviews:
        try:
            current_reviews = json.loads(i.reviews)
            if not isinstance(current_reviews, list):
                current_reviews = []
        except Exception:
            current_reviews = []
            
    review_date = data.date or datetime.now().strftime("%d %b %Y")
    new_entry = {
        "id": len(current_reviews) + 1,
        "student_id": data.student_id,
        "student_name": data.student_name,
        "student": data.student_name,
        "rating": max(1, min(5, data.rating)),
        "comment": data.comment.strip(),
        "date": review_date,
        "status": "Approved"
    }
    current_reviews.insert(0, new_entry)
    i.reviews = json.dumps(current_reviews)
    db.commit()
    db.refresh(i)
    
    # Log activity
    db.add(ActivityLog(
        text=f"Review added for Coach {i.name} by {data.student_name} ({data.rating} Stars)",
        type="review",
        school=i.school or ""
    ))
    db.commit()
    
    return {
        "message": "Review submitted successfully",
        "review": new_entry,
        "reviews": current_reviews,
        "total_reviews": len(current_reviews),
        "instructor": instructor_to_dict(i)
    }


@app.post("/api/instructors")
def create_instructor(data: InstructorCreate, request: Request, db: OrmSession = Depends(get_db)):
    user_id = None
    email_clean = (data.email or "").strip().lower()
    
    if email_clean:
        # Check if this instructor already exists and is Active at another school
        existing_inst = db.query(Instructor).filter(func.lower(Instructor.email) == email_clean).first()
        if existing_inst:
            existing_active = existing_inst.is_active if getattr(existing_inst, 'is_active', None) is not None else True
            existing_school = (existing_inst.school or "").strip()
            target_sch = (data.school or "").strip()
            if existing_active and existing_school and existing_school.lower() != "individual / freelance coach":
                if target_sch.lower() != existing_school.lower():
                    raise HTTPException(
                        status_code=400,
                        detail=f"Coach {existing_inst.name} is currently Active at '{existing_school}'. An Active coach cannot switch to or be added by another school ('{target_sch}'). Please deactivate them at '{existing_school}' first."
                    )

        existing_user = db.query(User).filter(func.lower(User.email) == email_clean).first()
        if existing_user:
            user_already_has_inst = db.query(Instructor).filter(Instructor.user_id == existing_user.id).first()
            if user_already_has_inst:
                raise HTTPException(
                    status_code=400,
                    detail=f"The email '{email_clean}' is already linked to Coach {user_already_has_inst.name}. Please use a unique email for this coach."
                )
            user_id = existing_user.id
            if data.password and len(data.password.strip()) >= 6:
                existing_user.password_hash = hash_password(data.password.strip())
                existing_user.password_plain = data.password.strip()
                existing_user.role = "coach"
                existing_user.approval_status = "approved"
        elif data.password and len(data.password.strip()) >= 6:
            new_user = User(
                email=email_clean,
                password_hash=hash_password(data.password.strip()),
                password_plain=data.password.strip(),
                role="coach",
                auth_provider="email",
                approval_status="approved",
                created_by_school=True
            )
            db.add(new_user)
            db.flush()
            user_id = new_user.id

    coach_school = data.school or "Individual / Freelance Coach"
    coach_location = (data.location or "").strip()
    if coach_school and coach_school != "Individual / Freelance Coach":
        school_record = db.query(School).filter(func.lower(School.name) == coach_school.lower().strip()).first()
        if school_record:
            parts = [p for p in [school_record.city, school_record.country] if p]
            if parts:
                coach_location = ", ".join(parts)
    if not coach_location:
        coach_location = "Oahu, HI"

    raw_langs = getattr(data, 'languages', None)
    saved_langs = ["English"]
    if isinstance(raw_langs, list) and len(raw_langs) > 0:
        saved_langs = [str(l).strip() for l in raw_langs if str(l).strip()]
    elif isinstance(raw_langs, str) and raw_langs.strip():
        saved_langs = [l.strip() for l in raw_langs.split(',') if l.strip()]
    if not saved_langs:
        saved_langs = ["English"]

    instructor = Instructor(
        user_id=user_id,
        name=data.name,
        email=email_clean or "",
        phone=(data.phone or "").strip(),
        dob=data.dob or "",
        age=data.age or 28,
        gender=data.gender or "Male",
        fitness_level=data.fitness_level or "Elite",
        experience=data.experience or "2 Years",
        certifications=json.dumps(data.certifications),
        languages=json.dumps(saved_langs),
        image=data.image or "",
        bio=(data.bio or "").strip(),
        school=coach_school,
        location=coach_location,
    )
    db.add(instructor)
    db.commit()
    db.refresh(instructor)
    db.add(ActivityLog(text=f"New instructor {data.name} joined the team", type="group", school=instructor.school or data.school or ""))
    db.commit()

    # Send Welcome Email via AquaticX SMTP
    if email_clean:
        try:
            app_base_url = get_app_base_url(request)
            coach_portal_link = f"{app_base_url}/coach-portal?code={getattr(instructor, 'unique_code', None) or instructor.id}"
            pass_info = f"<li><strong>Password:</strong> {data.password.strip()}</li>" if (data.password and len(data.password.strip()) >= 6) else ""
            coach_html = f"""
            <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; background: #0F172A; color: #F8FAFC; border-radius: 16px; max-width: 540px; margin: auto;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <h1 style="color: #00F2FE; margin: 0; font-size: 24px;">🏄 {instructor.school or 'Surf School'}</h1>
                    <p style="color: #94A3B8; font-size: 13px; margin: 4px 0 0 0;">Coach Account Access &amp; Portal Invitation</p>
                </div>
                <div style="background: rgba(255,255,255,0.05); padding: 20px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
                    <h3 style="margin-top: 0; color: #F1F5F9;">Aloha {data.name}! 🏄‍♂️</h3>
                    <p style="font-size: 14px; line-height: 1.6; color: #CBD5E1;">
                        You have been registered as an Instructor / Coach at <strong>{instructor.school or 'Surf School'}</strong>.
                    </p>
                    <div style="background: rgba(13, 148, 136, 0.15); border: 1px solid rgba(13, 148, 136, 0.4); padding: 14px; border-radius: 10px; margin: 16px 0;">
                        <p style="margin: 0 0 8px 0; font-weight: 700; color: #2DD4BF; font-size: 13px;">🔑 Your Coach Login Details:</p>
                        <ul style="font-size: 13px; color: #F8FAFC; margin: 0; padding-left: 18px; line-height: 1.8;">
                            <li><strong>Login Email ID:</strong> {email_clean}</li>
                            {pass_info}
                            <li><strong>School Affiliation:</strong> {instructor.school or 'Independent'}</li>
                        </ul>
                    </div>
                    <p style="font-size: 13px; color: #94A3B8;">
                        You can log in anytime to manage your assigned students, view session schedules, and log athlete performance.
                    </p>
                </div>
                <div style="text-align: center; margin: 24px 0 16px 0;">
                    <a href="{coach_portal_link}" style="background: linear-gradient(135deg, #2DD4BF 0%, #0D9488 100%); color: #0F172A; text-decoration: none; font-weight: 800; font-size: 15px; padding: 14px 30px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 18px rgba(13,148,136,0.45);">
                        🏄 Open Your Coach Portal →
                    </a>
                </div>
                <p style="font-size: 11px; color: #64748B; text-align: center; word-break: break-all; margin: 0 0 8px 0;">
                    Direct link: <a href="{coach_portal_link}" style="color: #2DD4BF;">{coach_portal_link}</a>
                </p>
                <p style="font-size: 11px; color: #64748B; text-align: center; margin-top: 16px;">
                    Sent via {instructor.school or 'athnexlive'} / athnexlive SMTP Server
                </p>
            </div>
            """
            send_smtp_email(email_clean, f"🏄 Welcome Coach {data.name} — athnexlive Login Access", coach_html)
        except Exception as e:
            print(f"Failed to send instructor invitation email to {email_clean}: {e}")

    return instructor_to_dict(instructor)


@app.put("/api/instructors/{instructor_id}")
def update_instructor(instructor_id: int, data: InstructorUpdate, request: Request, db: OrmSession = Depends(get_db)):
    auth_header = request.headers.get("authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
        payload = verify_token(token)
        if payload:
            user_role = (payload.get("role") or "").lower().strip()
            if user_role in ["admin", "school", "school_admin", "schooladmin"]:
                raise HTTPException(
                    status_code=403,
                    detail="School admins are not permitted to edit coach details. Coach profiles can only be updated by the coach or platform super admin."
                )
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        i = db.query(Instructor).filter(Instructor.user_id == instructor_id).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")

    if data.name is not None:
        clean_name = data.name.strip()
        i.name = clean_name
        if i.user_rel:
            i.user_rel.name = clean_name
        elif i.email:
            linked_user = db.query(User).filter(func.lower(User.email) == i.email.lower().strip()).first()
            if linked_user:
                linked_user.name = clean_name
    if data.email is not None:
        i.email = data.email.strip().lower()
        if i.user_rel:
            i.user_rel.email = data.email.strip().lower()
    if data.phone is not None:
        i.phone = data.phone.strip()
    if data.dob is not None:
        i.dob = data.dob.strip()
        c_age = calculate_age_from_dob(data.dob)
        if c_age is not None:
            i.age = c_age
    if data.age is not None:
        i.age = data.age
    if data.gender is not None:
        i.gender = data.gender
    if data.fitness_level is not None:
        i.fitness_level = data.fitness_level
    if data.experience is not None:
        i.experience = data.experience
    if data.bio is not None:
        i.bio = data.bio
    if data.rates is not None:
        i.rates = data.rates
    if data.location is not None:
        i.location = data.location
    if data.is_active is not None:
        i.is_active = bool(data.is_active)
        if i.user_rel:
            i.user_rel.is_active = bool(data.is_active)

    if data.school is not None:
        target_school = data.school.strip()
        current_school = (i.school or "").strip()
        is_currently_active = i.is_active if getattr(i, 'is_active', None) is not None else True
        if is_currently_active and target_school.lower() != current_school.lower():
            if current_school and current_school.lower() != "individual / freelance coach":
                raise HTTPException(
                    status_code=400,
                    detail=f"Coach {i.name} is currently Active at '{current_school}'. Active coaches cannot switch to another school. Please set status to Inactive before transferring."
                )
        if target_school.lower() != current_school.lower():
            if target_school.lower() == "individual / freelance coach":
                i.is_active = True
                i.approval_status = "approved"
                i.is_head_coach = False
                if i.user_rel:
                    i.user_rel.is_active = True
            else:
                i.approval_status = "pending"
                i.is_active = True
                i.is_head_coach = False
                if i.user_rel:
                    i.user_rel.is_active = True
        i.school = data.school
        if i.user_rel:
            i.user_rel.school_name = data.school
    if data.image is not None:
        i.image = data.image
    if data.certifications is not None:
        i.certifications = json.dumps(data.certifications)
    if data.specializations is not None:
        i.specializations = json.dumps(data.specializations)
    if data.languages is not None:
        langs_val = data.languages
        parsed_langs = ["English"]
        if isinstance(langs_val, list):
            parsed_langs = [str(l).strip() for l in langs_val if str(l).strip()]
        elif isinstance(langs_val, str) and langs_val.strip():
            parsed_langs = [l.strip() for l in langs_val.split(',') if l.strip()]
        if not parsed_langs:
            parsed_langs = ["English"]
        i.languages = json.dumps(parsed_langs)

    db.commit()
    db.refresh(i)
    return instructor_to_dict(i)


class HeadCoachToggleRequest(BaseModel):
    is_head_coach: Optional[bool] = None


@app.post("/api/instructors/{instructor_id}/toggle-head-coach")
@app.patch("/api/instructors/{instructor_id}/head-coach")
def toggle_head_coach(
    instructor_id: int,
    data: Optional[HeadCoachToggleRequest] = None,
    authorization: Optional[str] = Header(None),
    db: OrmSession = Depends(get_db)
):
    caller = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]
        payload = verify_token(token)
        if payload and payload.get("user_id"):
            caller = db.query(User).filter(User.id == payload.get("user_id")).first()

    if not caller:
        raise HTTPException(status_code=401, detail="Authentication required to manage roles.")

    caller_role = (caller.role or "").lower().strip()
    caller_is_admin = caller_role in ["admin", "superadmin", "school_admin", "schooladmin"] or (caller_role == "guest_admin" and getattr(caller, "guest_role", "") != "view_admin") or (caller_role in ["coach", "head_coach"] and bool(getattr(caller, "is_head_coach", False)))
    if not caller_is_admin:
        raise HTTPException(status_code=403, detail="Unauthorized: Only School Admin can assign or remove Head Coach privileges.")

    # Prioritize exact match on instructor ID
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        i = db.query(Instructor).filter(Instructor.user_id == instructor_id).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")

    current_val = bool(getattr(i, 'is_head_coach', False))
    if data and data.is_head_coach is not None:
        new_val = bool(data.is_head_coach)
    else:
        new_val = not current_val

    i.is_head_coach = new_val

    # Single Head Coach rule: If promoted, demote any other coaches in the same school!
    if new_val and i.school and i.school.lower().strip() != "individual / freelance coach":
        school_norm = i.school.lower().strip()
        other_coaches = db.query(Instructor).filter(
            func.lower(Instructor.school) == school_norm,
            Instructor.id != i.id
        ).all()
        for oc in other_coaches:
            oc.is_head_coach = False
            if oc.user_rel:
                oc.user_rel.is_head_coach = False
            elif oc.user_id:
                db.query(User).filter(User.id == oc.user_id).update({"is_head_coach": False})

    target_user = None
    if i.user_rel:
        target_user = i.user_rel
    elif i.user_id:
        target_user = db.query(User).filter(User.id == i.user_id).first()
    elif i.email:
        target_user = db.query(User).filter(func.lower(User.email) == i.email.lower().strip()).first()
        if target_user:
            i.user_id = target_user.id

    if not target_user and i.email and new_val:
        sch_id = None
        if i.school and i.school.lower().strip() != "individual / freelance coach":
            sch = db.query(School).filter(func.lower(School.name) == i.school.lower().strip()).first()
            if sch:
                sch_id = sch.id
        target_user = User(
            email=i.email.lower().strip(),
            name=i.name,
            role="coach",
            is_head_coach=True,
            school_name=i.school,
            school_id=sch_id,
            auth_provider="email",
            approval_status="approved",
            created_by_school=True
        )
        db.add(target_user)
        db.flush()
        i.user_id = target_user.id

    if target_user:
        target_user.is_head_coach = new_val
        if i.school and i.school.lower().strip() != "individual / freelance coach":
            sch = db.query(School).filter(func.lower(School.name) == i.school.lower().strip()).first()
            if sch:
                target_user.school_id = sch.id
                target_user.school_name = sch.name

    status_label = "promoted to Head Coach" if new_val else "removed as Head Coach"
    db.add(ActivityLog(
        text=f"{i.name} was {status_label} by {caller.name or 'Admin'}",
        type="individual",
        school=i.school or (caller.school_name or "")
    ))

    db.commit()
    db.refresh(i)

    return {
        "success": True,
        "instructor_id": i.id,
        "is_head_coach": new_val,
        "message": f"{i.name} is now {'Head Coach' if new_val else 'a regular Coach'}.",
        "instructor": instructor_to_dict(i)
    }


@app.patch("/api/instructors/{instructor_id}/toggle-status")
@app.put("/api/instructors/{instructor_id}/status")
async def toggle_instructor_status(instructor_id: int, request: Request, db: OrmSession = Depends(get_db)):
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        i = db.query(Instructor).filter(Instructor.user_id == instructor_id).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")

    body = {}
    try:
        body = await request.json()
    except Exception:
        pass

    if "is_active" in body and body["is_active"] is not None:
        new_active = bool(body["is_active"])
    else:
        current_active = i.is_active if getattr(i, 'is_active', None) is not None else True
        new_active = not current_active

    i.is_active = new_active
    if i.user_rel:
        i.user_rel.is_active = new_active

    db.commit()
    db.refresh(i)
    return instructor_to_dict(i)


@app.delete("/api/instructors/{instructor_id}")
def delete_instructor(instructor_id: int, db: OrmSession = Depends(get_db)):
    # Resolve instructor record (prefer Instructor.id, fallback to Instructor.user_id)
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        i = db.query(Instructor).filter(Instructor.user_id == instructor_id).first()

    # If not found by instructor table, try resolving via User table
    if not i:
        u = db.query(User).filter(User.id == instructor_id).first()
        if u:
            i = db.query(Instructor).filter(Instructor.user_id == u.id).first()

    try:
        if i:
            target_user_id = i.user_id
            coach_id = i.id

            # 1. Unlink all students assigned to this coach (do NOT delete students)
            db.query(Student).filter(Student.instructor_id == coach_id).update(
                {"instructor_id": None}, synchronize_session=False
            )


            # 3. Delete sessions belonging to this coach
            db.query(SurfSession).filter(SurfSession.instructor_id == coach_id).delete(
                synchronize_session=False
            )

            # 4. Delete mock heat waves and mock heats
            try:
                coach_heat_ids = [h.id for h in db.query(MockHeat).filter(MockHeat.coach_id == coach_id).all()]
                if coach_heat_ids:
                    db.query(MockHeatWave).filter(MockHeatWave.mock_heat_id.in_(coach_heat_ids)).delete(synchronize_session=False)
                    try:
                        from sqlalchemy import text
                        db.execute(text("DELETE FROM mock_heat_participants WHERE heat_id IN :ids"), {"ids": tuple(coach_heat_ids)})
                    except Exception:
                        pass
                    db.query(MockHeat).filter(MockHeat.coach_id == coach_id).delete(synchronize_session=False)
            except Exception:
                pass

            # 5. Delete instructor leaves
            try:
                db.query(InstructorLeave).filter(InstructorLeave.instructor_id == coach_id).delete(
                    synchronize_session=False
                )
            except Exception:
                pass

            # 6. Delete the instructor record itself FIRST
            db.delete(i)
            db.commit()

            # 7. Delete linked user account (after instructor is successfully deleted)
            if target_user_id:
                try:
                    # Clean any student child logs if this user account was also tested as a student
                    stud_ids = [s.id for s in db.query(Student).filter(Student.user_id == target_user_id).all()]
                    if stud_ids:
                        db.query(AttendanceRecord).filter(AttendanceRecord.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(SurfSession).filter(SurfSession.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(MockHeat).filter(MockHeat.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(Badge).filter(Badge.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(NutritionLog).filter(NutritionLog.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(SCLog).filter(SCLog.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(TechnicalLog).filter(TechnicalLog.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(MentalLog).filter(MentalLog.student_id.in_(stud_ids)).delete(synchronize_session=False)
                        db.query(Student).filter(Student.id.in_(stud_ids)).delete(synchronize_session=False)

                    db.query(User).filter(User.id == target_user_id).delete(synchronize_session=False)
                    db.commit()
                except Exception as user_err:
                    db.rollback()
                    print(f"Warning: could not delete user account {target_user_id}: {user_err}")

            return {"message": "Instructor deleted successfully"}

        # Fallback: no instructor record found, but a user record may exist
        u = db.query(User).filter(User.id == instructor_id).first()
        if u:
            db.delete(u)
            db.commit()
            return {"message": "Instructor deleted successfully"}

        raise HTTPException(status_code=404, detail="Instructor not found")

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"Error deleting instructor {instructor_id}: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to delete instructor: {str(e)}")


# ─── Leave Requests ──────────────────────────────────────────────────────────

def resolve_instructor(instructor_id: int, db: OrmSession) -> Optional[Instructor]:
    inst = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not inst:
        inst = db.query(Instructor).filter(Instructor.user_id == instructor_id).first()
    return inst


@app.post("/api/instructors/{instructor_id}/leave-requests")
def apply_instructor_leave(instructor_id: int, data: LeaveRequestCreate, db: OrmSession = Depends(get_db)):
    inst = resolve_instructor(instructor_id, db)
    if not inst:
        raise HTTPException(status_code=404, detail="Instructor not found")

    start_str = data.start_date.strip()[:10]
    end_str = data.end_date.strip()[:10] if data.end_date else start_str
    try:
        d1 = datetime.strptime(start_str, "%Y-%m-%d").date()
        d2 = datetime.strptime(end_str, "%Y-%m-%d").date()
        if d2 < d1:
            d1, d2 = d2, d1
            start_str, end_str = end_str, start_str
        total_days = max(1, (d2 - d1).days + 1)
    except Exception:
        total_days = 1

    leave = InstructorLeave(
        instructor_id=inst.id,
        school=inst.school or "Individual / Freelance Coach",
        leave_type=data.leave_type or "Casual Leave",
        start_date=start_str,
        end_date=end_str,
        total_days=total_days,
        reason=(data.reason or "").strip(),
        status="Pending",
        admin_notes=""
    )
    db.add(leave)
    db.commit()
    db.refresh(leave)

    try:
        db.add(ActivityLog(
            text=f"Leave request submitted by Coach {inst.name} ({leave.leave_type}: {leave.start_date} to {leave.end_date})",
            type="leave",
            school=inst.school or ""
        ))
        db.commit()
    except Exception:
        pass

    return leave_to_dict(leave)


@app.get("/api/instructors/{instructor_id}/leave-requests")
def get_instructor_leaves(instructor_id: int, db: OrmSession = Depends(get_db)):
    inst = resolve_instructor(instructor_id, db)
    if not inst:
        raise HTTPException(status_code=404, detail="Instructor not found")
    leaves = db.query(InstructorLeave).filter(InstructorLeave.instructor_id == inst.id).order_by(InstructorLeave.id.desc()).all()
    return [leave_to_dict(l) for l in leaves]


@app.get("/api/leave-requests")
def get_all_leave_requests(
    school: Optional[str] = None, 
    status: Optional[str] = None, 
    instructor_id: Optional[int] = None, 
    db: OrmSession = Depends(get_db),
    auth: Dict[str, Any] = Depends(require_auth)
):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    query = db.query(InstructorLeave)
    school_clean = (school or "").lower().strip()

    if not school_clean and not instructor_id:
        return []
    if school_clean == "none":
        return []
    if school_clean:
        _assert_school_access(auth, school)

    if school_clean and school_clean not in ["all", "super admin", "school admin", "superadmin"]:
        query = query.filter(func.lower(InstructorLeave.school) == school_clean)
    
    if status and status.lower() != "all":
        query = query.filter(func.lower(InstructorLeave.status) == status.lower().strip())

    if instructor_id:
        inst = resolve_instructor(instructor_id, db)
        if inst:
            query = query.filter(InstructorLeave.instructor_id == inst.id)

    leaves = query.order_by(InstructorLeave.id.desc()).all()
    return [leave_to_dict(l) for l in leaves]


@app.patch("/api/leave-requests/{leave_id}")
@app.put("/api/leave-requests/{leave_id}")
def update_leave_status(leave_id: int, data: LeaveStatusUpdate, db: OrmSession = Depends(get_db)):
    leave = db.query(InstructorLeave).filter(InstructorLeave.id == leave_id).first()
    if not leave:
        raise HTTPException(status_code=404, detail="Leave request not found")

    new_status = data.status.strip().capitalize()
    if new_status not in ["Approved", "Rejected", "Pending"]:
        raise HTTPException(status_code=400, detail="Invalid status. Must be Approved, Rejected, or Pending")

    leave.status = new_status
    if data.admin_notes is not None:
        leave.admin_notes = data.admin_notes.strip()
    leave.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(leave)

    try:
        inst_name = leave.instructor_rel.name if leave.instructor_rel else "Coach"
        db.add(ActivityLog(
            text=f"Leave request for {inst_name} was {new_status} by School Admin",
            type="leave",
            school=leave.school or ""
        ))
        db.commit()
    except Exception:
        pass

    return leave_to_dict(leave)


@app.delete("/api/leave-requests/{leave_id}")
def delete_leave_request(leave_id: int, db: OrmSession = Depends(get_db)):
    leave = db.query(InstructorLeave).filter(InstructorLeave.id == leave_id).first()
    if not leave:
        raise HTTPException(status_code=404, detail="Leave request not found")
    db.delete(leave)
    db.commit()
    return {"message": "Leave request deleted successfully"}


# ─── Students ─────────────────────────────────────────────────────────────────

@app.get("/api/superadmin/students")
def get_superadmin_students(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    students = db.query(Student).order_by(Student.id.desc()).all()
    return JSONResponse(
        content=[student_to_dict(s) for s in students],
        headers={"Cache-Control": "no-cache, no-store, must-revalidate"}
    )


@app.get("/api/students")
def get_students(school: Optional[str] = None, instructor_id: Optional[int] = None, email: Optional[str] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    if auth.get("is_student"):
        # Students can only query their own email
        target_email = (auth.get("email") or "").lower().strip()
        if email and email.lower().strip() != target_email:
            raise HTTPException(status_code=403, detail="Access denied")
        if not target_email:
            return []
        email = target_email
    if email:
        clean_email = email.lower().strip()
        query = db.query(Student).filter(func.lower(Student.email) == clean_email)
        st_list = query.all()
        if not auth.get("is_superadmin") and not auth.get("is_student"):
            for st in st_list:
                _assert_student_access(auth, st)
        def sort_st_by_sessions(st):
            cnt = db.query(SurfSession).filter(SurfSession.student_id == st.id).count()
            return (cnt, 1 if st.user_id else 0, st.id)
        st_list.sort(key=sort_st_by_sessions, reverse=True)
        return [student_to_dict(s) for s in st_list]

    if school and (school or "").lower().strip() != "none":
        _assert_school_access(auth, school)

    query = db.query(Student).order_by(Student.id.desc())
    school_clean = (school or "").lower().strip()

    if school_clean in ["all", "superadmin", "super admin"]:
        # Super admin ONLY — can see all students across all schools
        if instructor_id:
            query = query.filter(Student.instructor_id == instructor_id)
    elif school_clean:
        # Scoped to a specific school or freelance coach
        if instructor_id and school_clean == "individual / freelance coach":
            query = query.filter(
                or_(
                    func.trim(func.lower(Student.school)) == school_clean,
                    Student.instructor_id == instructor_id
                )
            )
        else:
            query = query.filter(func.trim(func.lower(Student.school)) == school_clean)
            if instructor_id:
                query = query.filter(Student.instructor_id == instructor_id)
    elif instructor_id:
        if not auth.get("is_superadmin"):
            inst_obj = db.query(Instructor).filter(Instructor.id == instructor_id).first()
            if not inst_obj:
                raise HTTPException(status_code=404, detail="Instructor not found")
            _assert_school_access(auth, inst_obj.school)
        query = query.filter(Student.instructor_id == instructor_id)
    else:
        # ❌ No school param — block to prevent full data leak
        # Return empty list — caller must always pass a school
        return []
    return [student_to_dict(s) for s in query.all()]


@app.get("/api/students/me")
def get_current_student(email: Optional[str] = None, user_id: Optional[int] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    if auth.get("is_student"):
        email = auth.get("email") or email
        user_id = auth.get("user_id") or user_id
    s = None
    if user_id:
        s = db.query(Student).filter(Student.user_id == user_id).first()
    if not s and email:
        candidates = db.query(Student).filter(func.lower(Student.email) == email.lower().strip()).all()
        if candidates:
            def sort_cand(c):
                cnt = db.query(SurfSession).filter(SurfSession.student_id == c.id).count()
                u_score = 2 if (user_id and c.user_id == user_id) else (1 if c.user_id else 0)
                return (cnt, u_score, c.id)
            s = max(candidates, key=sort_cand)
    if not s:
        u = None
        if email:
            u = db.query(User).filter(func.lower(User.email) == email.lower().strip()).first()
        elif user_id:
            u = db.query(User).filter(User.id == user_id).first()
        if u and u.role == "athlete":
            st_name = getattr(u, "name", None) or (u.email.split("@")[0].replace(".", " ").title() if u.email else "Registered Surfer")
            today_str = datetime.now().strftime("%Y-%m-%d")
            end_str = (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d")
            s = Student(
                user_id=u.id,
                name=st_name,
                email=u.email or "",
                level="Beginner",
                school=getattr(u, "school_name", "") or "",
                approval_status=getattr(u, "approval_status", "approved") or "approved",
                swimming_ability="Swimmer",
                start_date=today_str,
                end_date=end_str,
                course_duration="3 Days Course",
                session_time="06:30 AM - 08:30 AM"
            )
            db.add(s)
            try:
                db.commit()
                db.refresh(s)
            except Exception:
                db.rollback()
    if not s:
        raise HTTPException(status_code=404, detail="Student profile not found")
    _assert_student_access(auth, s)
    return _build_student_detail(s, db=db)


@app.get("/api/students/{student_ref}")
def get_student(student_ref: str, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    ref_clean = (student_ref or "").strip()
    if ref_clean.isdigit():
        sid = int(ref_clean)
        # 1. Look up student by their primary key ID first
        s = db.query(Student).filter(Student.id == sid).first()
        # 2. Only if no student with this Student.id exists, fall back to matching by user_id
        if not s:
            s = db.query(Student).filter(Student.user_id == sid).first()
        if not s:
            # Check if student_id is a User ID with athlete role
            u = db.query(User).filter(User.id == sid).first()
            if u and u.role == "athlete":
                st_name = getattr(u, "name", None) or (u.email.split("@")[0].replace(".", " ").title() if u.email else "Registered Surfer")
                today_str = datetime.now().strftime("%Y-%m-%d")
                end_str = (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d")
                s = Student(
                    user_id=u.id,
                    name=st_name,
                    email=u.email or "",
                    level="Beginner",
                    school=getattr(u, "school_name", "") or "",
                    approval_status=getattr(u, "approval_status", "approved") or "approved",
                    swimming_ability="Swimmer",
                    start_date=today_str,
                    end_date=end_str,
                    course_duration="3 Days Course",
                    session_time="06:30 AM - 08:30 AM"
                )
                db.add(s)
                try:
                    db.commit()
                    db.refresh(s)
                except Exception:
                    db.rollback()
    else:
        s = db.query(Student).filter(func.lower(Student.unique_code) == ref_clean.lower()).first()
    if not s:
        raise HTTPException(status_code=404, detail="Student not found")
    _assert_student_access(auth, s)
    return _build_student_detail(s, db=db)


def _build_student_detail(s: Student, db: OrmSession):
    d = student_to_dict(s)
    d["badges"] = [b.badge_level for b in s.badges]
    
    # Query sessions strictly belonging to this student
    clean_name = s.name.strip().lower() if s.name else ""
    session_filters = [SurfSession.student_id == s.id]
    if clean_name:
        # Match unassigned sessions where student_id is NULL or 0 and name matches
        session_filters.append(
            and_(
                or_(SurfSession.student_id.is_(None), SurfSession.student_id == 0),
                or_(
                    func.lower(SurfSession.student_name) == clean_name,
                    func.lower(SurfSession.guest_name) == clean_name
                )
            )
        )
    all_sess = db.query(SurfSession).filter(or_(*session_filters)).order_by(SurfSession.id.desc()).all()

    # School isolation: verify session school matches student school
    clean_school = s.school.strip().lower() if s.school else ""
    generic_schools = ['surf academy', 'no school selected', 'your selected surf school', 'athnex', 'athnex live', 'all']
    if clean_school and clean_school not in generic_schools:
        filtered_sess = []
        for sess in all_sess:
            sess_dict = session_to_dict(sess, db)
            sess_school = (sess_dict.get("school") or "").strip().lower()
            if sess_school and sess_school not in generic_schools:
                if sess_school != clean_school and sess_school not in clean_school and clean_school not in sess_school:
                    continue
            filtered_sess.append(sess)
        all_sess = filtered_sess

    d["session_count"] = len(all_sess)
    d["sessions"] = [session_to_dict(sess) for sess in all_sess]
    
    # Resolve coach from latest session if sessions exist
    if all_sess:
        for sess in all_sess:
            if sess.instructor_rel and sess.instructor_rel.name and sess.instructor_rel.name not in ["—", "Coach", "Not Assigned Yet", "Assigned Surf Coach"]:
                d["instructor"] = sess.instructor_rel.name
                d["instructor_id"] = sess.instructor_id
                if s.instructor_id != sess.instructor_id:
                    try:
                        s.instructor_id = sess.instructor_id
                        db.commit()
                    except Exception:
                        db.rollback()
                break
    return d


@app.post("/api/students")
def create_student(data: StudentCreate, request: Request, db: OrmSession = Depends(get_db)):
    clean_email = (data.email or "").lower().strip()
    if clean_email:
        existing_student = db.query(Student).filter(func.lower(Student.email) == clean_email).first()
        if existing_student:
            raise HTTPException(status_code=400, detail=f"Email '{clean_email}' already exists. Please use a different email.")
        existing_acct = db.query(User).filter(func.lower(User.email) == clean_email).first()
        if existing_acct and not getattr(existing_acct, "deletion_scheduled_at", None):
            raise HTTPException(status_code=400, detail=f"Email '{clean_email}' already exists. Please use a different email.")

    # Auto-calculate end_date if start_date is provided
    end_date = data.end_date
    if data.start_date and not end_date:
        try:
            total_days = 3
            for token in (data.course_duration or "3 Days Course").split():
                if token.isdigit():
                    total_days = int(token)
                    break
            s_date = datetime.strptime(data.start_date.strip(), "%Y-%m-%d").date()
            e_date = s_date + timedelta(days=total_days - 1)
            end_date = e_date.strftime("%Y-%m-%d")
        except Exception:
            pass

    # If admin sets an initial password, create the User account directly
    user_id = None
    if data.password and data.email:
        existing_user = db.query(User).filter(User.email == data.email.lower().strip()).first()
        if not existing_user:
            new_user = User(
                email=data.email.lower().strip(),
                password_hash=hash_password(data.password),
                password_plain=data.password,
                role="athlete",
                auth_provider="email",
                created_by_school=True
            )
            db.add(new_user)
            db.flush()
            user_id = new_user.id
        else:
            user_id = existing_user.id

    student_school = data.school
    if data.instructor_id:
        inst = db.query(Instructor).filter(Instructor.id == data.instructor_id).first()
        if inst and inst.school:
            if inst.school.lower().strip() == "individual / freelance coach":
                student_school = "Individual / Freelance Coach"
            elif not student_school:
                student_school = inst.school
    if not student_school:
        student_school = (data.school or "").strip()

    computed_age = data.age
    if data.dob:
        c_age = calculate_age_from_dob(data.dob)
        if c_age is not None:
            computed_age = c_age

    student = Student(
        user_id=user_id,
        name=data.name, email=data.email, level=data.level,
        instructor_id=data.instructor_id,
        image=data.image or "",
        last_active="Today",
        dob=data.dob or "",
        age=computed_age,
        gender=data.gender or "Male",
        whatsapp_number=data.whatsapp_number or "",
        guests_count=len(data.guests_details) if data.guests_details else (data.guests_count or 0),
        course_duration=data.course_duration or "3 Days Course",
        start_date=data.start_date or datetime.now().strftime("%Y-%m-%d"),
        end_date=end_date or "",
        session_time=data.session_time,
        swimming_ability=data.swimming_ability or "Swimmer",
        reminder_preference=data.reminder_preference or "WhatsApp Text",
        reminder_sent=bool(data.reminder_sent),
        guests_details=json.dumps(data.guests_details or []),
        school=student_school,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    db.add(ActivityLog(text=f"{data.name} joined as a new student", type="group", school=student_school or ""))
    db.commit()
    db.refresh(student)

    # Send Welcome Email via AquaticX SMTP
    if data.email:
        try:
            import secrets as _secrets
            if not student.invite_token:
                student.invite_token = _secrets.token_urlsafe(32)
                db.commit()
            send_student_welcome_email(
                student_email=data.email,
                student_name=data.name,
                student_school=student_school,
                invite_token=student.invite_token,
                course_duration=data.course_duration or "3 Days Course",
                session_time=data.session_time,
                password=data.password,
                app_base_url=get_app_base_url(request)
            )
        except Exception as e:
            print(f"Failed to send student welcome email to {data.email}: {e}")

    res_dict = student_to_dict(student)
    if student.invite_token:
        res_dict["invite_token"] = student.invite_token
    return res_dict


@app.post("/api/students/bulk")
def create_students_bulk(
    students_data: List[StudentCreate],
    request: Request,
    background_tasks: BackgroundTasks,
    db: OrmSession = Depends(get_db)
):
    import secrets as _secrets
    created = []
    seen_in_batch = set()
    emails_to_send = []
    app_base_url = get_app_base_url(request)

    for data in students_data:
        if not data.name or not data.email:
            continue
        clean_email = data.email.lower().strip()
        target_school = (data.school or "").strip()
        batch_key = (clean_email, target_school.lower())
        if batch_key in seen_in_batch:
            continue
        seen_in_batch.add(batch_key)

        user_id = None
        if data.password and data.email:
            existing_user = db.query(User).filter(User.email == clean_email).first()
            if not existing_user:
                new_user = User(
                    email=clean_email,
                    password_hash=hash_password(data.password),
                    password_plain=data.password,
                    role="athlete",
                    auth_provider="email",
                    created_by_school=True
                )
                db.add(new_user)
                db.flush()
                user_id = new_user.id
            else:
                user_id = existing_user.id

        # Check if student already exists in this school
        existing_student = db.query(Student).filter(
            func.lower(Student.email) == clean_email,
            func.lower(Student.school) == target_school.lower()
        ).first()

        computed_age = data.age
        if data.dob:
            c_age = calculate_age_from_dob(data.dob)
            if c_age is not None:
                computed_age = c_age

        end_date = data.end_date
        if data.start_date and not end_date:
            try:
                total_days = 3
                for token in (data.course_duration or "3 Days Course").split():
                    if token.isdigit():
                        total_days = int(token)
                        break
                s_date = datetime.strptime(data.start_date.strip(), "%Y-%m-%d").date()
                e_date = s_date + timedelta(days=total_days - 1)
                end_date = e_date.strftime("%Y-%m-%d")
            except Exception:
                pass

        target_student = None
        if existing_student:
            # Update existing student record instead of creating duplicate
            existing_student.name = data.name.strip()
            if user_id:
                existing_student.user_id = user_id
            if data.level:
                existing_student.level = data.level
            if data.dob:
                existing_student.dob = data.dob
            if computed_age is not None:
                existing_student.age = computed_age
            if data.instructor_id is not None:
                existing_student.instructor_id = data.instructor_id
            if data.whatsapp_number:
                existing_student.whatsapp_number = data.whatsapp_number
            if data.course_duration:
                existing_student.course_duration = data.course_duration
            if data.start_date:
                existing_student.start_date = data.start_date
            if end_date:
                existing_student.end_date = end_date
            if data.session_time:
                existing_student.session_time = data.session_time
            if data.swimming_ability:
                existing_student.swimming_ability = data.swimming_ability
            if not existing_student.invite_token:
                existing_student.invite_token = _secrets.token_urlsafe(32)
            db.flush()
            target_student = existing_student
            created.append(student_to_dict(existing_student))
        else:
            new_invite_token = _secrets.token_urlsafe(32)
            student = Student(
                user_id=user_id,
                name=data.name.strip(),
                email=clean_email,
                level=data.level or "Beginner",
                dob=data.dob or "",
                age=computed_age,
                instructor_id=data.instructor_id,
                image=data.image or "",
                last_active="Today",
                whatsapp_number=data.whatsapp_number or "",
                guests_count=len(data.guests_details) if data.guests_details else (data.guests_count or 0),
                course_duration=data.course_duration or "3 Days Course",
                start_date=data.start_date or datetime.now().strftime("%Y-%m-%d"),
                end_date=end_date or "",
                session_time=data.session_time,
                swimming_ability=data.swimming_ability or "Swimmer",
                reminder_preference=data.reminder_preference or "WhatsApp Text",
                reminder_sent=bool(data.reminder_sent),
                guests_details=json.dumps(data.guests_details or []),
                school=target_school,
                invite_token=new_invite_token
            )
            db.add(student)
            db.flush()
            target_student = student
            created.append(student_to_dict(student))

        if target_student and clean_email:
            emails_to_send.append({
                "student_email": clean_email,
                "student_name": data.name.strip(),
                "student_school": target_school,
                "invite_token": target_student.invite_token,
                "course_duration": data.course_duration or "3 Days Course",
                "session_time": data.session_time or "",
                "password": data.password,
                "app_base_url": app_base_url
            })
    
    db.commit()
    bulk_school = (students_data[0].school if students_data and students_data[0].school else "")
    db.add(ActivityLog(text=f"Imported/updated {len(created)} students & sent welcome emails", type="group", school=bulk_school))
    db.commit()

    # Dispatch welcome emails in background
    def dispatch_bulk_emails(email_list):
        for item in email_list:
            try:
                send_student_welcome_email(**item)
            except Exception as e:
                print(f"Error dispatching bulk email to {item.get('student_email')}: {e}")

    if emails_to_send:
        background_tasks.add_task(dispatch_bulk_emails, emails_to_send)

    return {"message": f"Successfully processed {len(created)} students and dispatched welcome emails", "students": created}


class AttendanceCreate(BaseModel):
    student_id: int
    date: Optional[str] = None # YYYY-MM-DD (defaults to today)
    present_status: Optional[str] = "Present"
    guests_present: Optional[int] = 0
    notes: Optional[str] = ""


@app.get("/api/attendance")
def get_all_attendance(date: Optional[str] = None, student_id: Optional[int] = None, db: OrmSession = Depends(get_db)):
    query = db.query(AttendanceRecord)
    if date:
        query = query.filter(AttendanceRecord.date == date)
    if student_id:
        query = query.filter(AttendanceRecord.student_id == student_id)
    records = query.order_by(AttendanceRecord.id.desc()).all()
    return [
        {
            "id": r.id,
            "student_id": r.student_id,
            "student_name": r.student_rel.name if r.student_rel else "Unknown",
            "date": r.date,
            "present_status": r.present_status,
            "guests_present": r.guests_present,
            "day_number": r.day_number,
            "remaining_days": r.remaining_days,
            "notes": r.notes,
            "created_at": r.created_at.strftime("%Y-%m-%d %H:%M:%S") if r.created_at else "",
        }
        for r in records
    ]


@app.get("/api/students/{student_id}/attendance")
def get_student_attendance(student_id: int, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    records = db.query(AttendanceRecord).filter(AttendanceRecord.student_id == student_id).order_by(AttendanceRecord.date.desc()).all()
    return [
        {
            "id": r.id,
            "date": r.date,
            "present_status": r.present_status,
            "guests_present": r.guests_present,
            "day_number": r.day_number,
            "remaining_days": r.remaining_days,
            "notes": r.notes,
        }
        for r in records
    ]


@app.post("/api/attendance")
def record_attendance(data: AttendanceCreate, db: OrmSession = Depends(get_db)):
    """Tamper-proof daily attendance marking & updating endpoint."""
    student = db.query(Student).filter(Student.id == data.student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    today_str = data.date or datetime.now().strftime("%Y-%m-%d")

    # Check for existing record on the same date (allow toggling/updating)
    existing = db.query(AttendanceRecord).filter(
        AttendanceRecord.student_id == data.student_id,
        AttendanceRecord.date == today_str
    ).first()
    if existing:
        existing.present_status = data.present_status or "Present"
        if data.notes is not None:
            existing.notes = data.notes
        if data.guests_present is not None:
            existing.guests_present = data.guests_present

        attended_count = db.query(AttendanceRecord).filter(
            AttendanceRecord.student_id == data.student_id,
            AttendanceRecord.present_status == "Present"
        ).count()

        dur_str = student.course_duration or "3 Days Course"
        total_days = 3
        for token in dur_str.split():
            if token.isdigit():
                total_days = int(token)
                break

        existing.day_number = max(1, attended_count)
        existing.remaining_days = max(0, total_days - attended_count)
        student.last_active = "Today"
        db.commit()
        db.refresh(existing)

        return {
            "message": f"Attendance updated for {student.name}",
            "attendance_id": existing.id,
            "day_number": existing.day_number,
            "remaining_days": existing.remaining_days,
            "date": existing.date,
            "status": existing.present_status
        }

    # Calculate day number from previous attendance count
    attended_count = db.query(AttendanceRecord).filter(
        AttendanceRecord.student_id == data.student_id,
        AttendanceRecord.present_status == "Present"
    ).count()

    # Parse course total days
    dur_str = student.course_duration or "3 Days Course"
    total_days = 3
    for token in dur_str.split():
        if token.isdigit():
            total_days = int(token)
            break

    next_day_num = attended_count + 1 if data.present_status == "Present" else attended_count
    remaining = max(0, total_days - next_day_num)

    rec = AttendanceRecord(
        student_id=data.student_id,
        date=today_str,
        present_status=data.present_status or "Present",
        guests_present=data.guests_present or 0,
        day_number=next_day_num,
        remaining_days=remaining,
        notes=data.notes or ""
    )
    db.add(rec)
    
    # Update student last_active and reminder status if needed
    student.last_active = "Today"
    db.commit()
    db.refresh(rec)

    return {
        "message": f"Attendance marked for {student.name}",
        "attendance_id": rec.id,
        "day_number": rec.day_number,
        "remaining_days": rec.remaining_days,
        "date": rec.date,
        "status": rec.present_status
    }


class AttendanceBulkItem(BaseModel):
    student_id: int
    date: Optional[str] = None
    present_status: Optional[str] = "Present"


class AttendanceBulkCreate(BaseModel):
    items: List[AttendanceBulkItem]


@app.post("/api/attendance/bulk")
def record_bulk_attendance(payload: AttendanceBulkCreate, db: OrmSession = Depends(get_db)):
    updated_records = []
    for item in payload.items:
        student = db.query(Student).filter(Student.id == item.student_id).first()
        if not student:
            continue
        date_str = item.date or datetime.now().strftime("%Y-%m-%d")
        existing = db.query(AttendanceRecord).filter(
            AttendanceRecord.student_id == item.student_id,
            AttendanceRecord.date == date_str
        ).first()
        status_val = item.present_status or "Present"
        if existing:
            existing.present_status = status_val
            updated_records.append({"student_id": item.student_id, "status": status_val, "attendance_id": existing.id})
        else:
            attended_count = db.query(AttendanceRecord).filter(
                AttendanceRecord.student_id == item.student_id,
                AttendanceRecord.present_status == "Present"
            ).count()
            dur_str = student.course_duration or "3 Days Course"
            total_days = 3
            for token in dur_str.split():
                if token.isdigit():
                    total_days = int(token)
                    break
            next_day_num = attended_count + 1 if status_val == "Present" else attended_count
            remaining = max(0, total_days - next_day_num)
            rec = AttendanceRecord(
                student_id=item.student_id,
                date=date_str,
                present_status=status_val,
                day_number=next_day_num,
                remaining_days=remaining
            )
            db.add(rec)
            updated_records.append({"student_id": item.student_id, "status": status_val})
        student.last_active = "Today"
    db.commit()
    return {"message": f"Updated attendance for {len(updated_records)} students", "records": updated_records}


@app.delete("/api/attendance/by-student-date")
def delete_attendance_by_student_date(student_id: int, date: str, db: OrmSession = Depends(get_db)):
    rec = db.query(AttendanceRecord).filter(
        AttendanceRecord.student_id == student_id,
        AttendanceRecord.date == date
    ).first()
    if rec:
        db.delete(rec)
        db.commit()
        return {"message": "Attendance record cleared", "deleted": True}
    return {"message": "No record found", "deleted": False}


@app.post("/api/admin/whatsapp-dispatch")
def whatsapp_dispatch_all(db: OrmSession = Depends(get_db)):
    """Module 3: WhatsApp batch dispatch & reminder log generator."""
    students = db.query(Student).all()
    dispatch_list = []
    
    for s in students:
        s_dict = student_to_dict(s)
        # Filter active students with valid whatsapp numbers
        if s_dict["whatsapp_number"] and s_dict["remaining_days"] > 0:
            s.reminder_sent = True
            dispatch_list.append({
                "student_id": s.id,
                "name": s.name,
                "whatsapp_number": s_dict["whatsapp_number"],
                "which_day": s_dict["which_day"],
                "total_days": s_dict["total_days"],
                "session_time": s.session_time or "",
                "wa_link": s_dict["wa_link"],
                "reminder_sent": True
            })
            
    db.commit()
    return {
        "status": "success",
        "count": len(dispatch_list),
        "dispatches": dispatch_list,
        "message": f"Successfully generated & flagged {len(dispatch_list)} daily WhatsApp reminders!"
    }


@app.post("/api/admin/whatsapp-reset")
def whatsapp_reset_daily(db: OrmSession = Depends(get_db)):
    """Module 2 & 3: Daily midnight reset for reminder flags."""
    db.query(Student).update({"reminder_sent": False})
    db.commit()
    return {"status": "success", "message": "Daily reminder flags reset for all active students."}


@app.post("/api/students/{student_id}/generate-invite")
def generate_invite(student_id: int, db: OrmSession = Depends(get_db)):
    """Generate a unique shareable invite token for a student record created by admin."""
    import secrets as _secrets
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    # If student already has an active invite token (e.g. from welcome email), reuse it!
    if student.invite_token:
        return {"token": student.invite_token, "student_id": student.id, "name": student.name, "email": student.email}
    # Generate a secure 32-byte URL-safe token
    token = _secrets.token_urlsafe(32)
    student.invite_token = token
    db.commit()
    return {"token": token, "student_id": student.id, "name": student.name, "email": student.email}



@app.get("/api/invite/{token}")
def get_invite_info(token: str, db: OrmSession = Depends(get_db)):
    """Return full student profile data for the direct student portal (no login needed)."""
    student = db.query(Student).filter(Student.invite_token == token).first()
    if not student:
        raise HTTPException(status_code=404, detail="Invalid or expired invite link")
    sch = db.query(School).first()
    sch_name = (student.school or (sch.name if sch else ""))
    password_set = bool(student.user_id and student.user_rel and student.user_rel.password_hash)
    instructor_name = None
    if student.instructor_id:
        instr = db.query(Instructor).filter(Instructor.id == student.instructor_id).first()
        if instr:
            instructor_name = instr.name
    return {
        "valid": True,
        "student_id": student.id,
        "unique_code": getattr(student, "unique_code", None) or f"STU-{student.id}",
        "name": student.name,
        "email": student.email or "",
        "level": student.level or "Beginner",
        "whatsapp_number": student.whatsapp_number or "",
        "instructor_id": student.instructor_id,
        "instructor_name": instructor_name,
        "session_time": student.session_time or "",
        "course_duration": student.course_duration or "3 Days Course",
        "start_date": student.start_date or "",
        "approval_status": student.approval_status or "approved",
        "school_name": sch_name,
        "image": student.image or "",
        "password_set": password_set,
    }


@app.post("/api/invite/{token}/set-password")
def set_invite_password(token: str, data: dict, db: OrmSession = Depends(get_db)):
    """Student sets their password via the invite link. Creates User account and links to student."""
    student = db.query(Student).filter(Student.invite_token == token).first()
    if not student:
        raise HTTPException(status_code=404, detail="Invalid or expired invite link")

    password = data.get("password", "").strip()
    if not password or len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    if student.user_id:
        user = db.query(User).filter(User.id == student.user_id).first()
        if user:
            user.password_hash = hash_password(password)
            user.password_plain = password
            db.commit()
            return {"success": True, "message": "Password updated successfully"}
        raise HTTPException(status_code=400, detail="Account already set up")

    email = student.email or ""
    if not email:
        raise HTTPException(status_code=400, detail="Student has no email address")

    existing_user = db.query(User).filter(func.lower(User.email) == email.lower()).first()
    if existing_user:
        student.user_id = existing_user.id
        existing_user.password_hash = hash_password(password)
        existing_user.password_plain = password
        db.commit()
        return {"success": True, "message": "Password set successfully. You can now log in."}

    user = User(
        email=email.lower(),
        password_hash=hash_password(password),
        password_plain=password,
        role="athlete",
        auth_provider="email",
        approval_status="approved",
        created_by_school=True
    )
    db.add(user)
    db.flush()
    student.user_id = user.id
    student.approval_status = "approved"
    db.add(ActivityLog(text=f"{student.name} set their password and activated their account", type="group", school=student.school or ""))
    db.commit()
    return {"success": True, "message": "Password set! You can now log in with your email."}


@app.post("/api/students/{student_id}/set-password")
def set_student_password(student_id: int, data: dict, db: OrmSession = Depends(get_db)):
    """Direct password setting from student profile page."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    password = data.get("password", "").strip()
    if not password or len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    
    email = student.email or ""
    if not email:
        raise HTTPException(status_code=400, detail="Student has no email address")
    
    if student.user_id:
        user = db.query(User).filter(User.id == student.user_id).first()
        if user:
            user.password_hash = hash_password(password)
            user.password_plain = password
            db.commit()
            return {"success": True, "message": "Password updated successfully"}
    
    existing_user = db.query(User).filter(func.lower(User.email) == email.lower()).first()
    if existing_user:
        student.user_id = existing_user.id
        existing_user.password_hash = hash_password(password)
        existing_user.password_plain = password
        db.commit()
        return {"success": True, "message": "Password updated successfully"}
    
    user = User(
        email=email.lower(),
        password_hash=hash_password(password),
        password_plain=password,
        role="athlete",
        auth_provider="email",
        approval_status="approved",
        created_by_school=True
    )
    db.add(user)
    db.flush()
    student.user_id = user.id
    student.approval_status = "approved"
    db.commit()
    return {"success": True, "message": "Password set! You can now log in anytime."}


@app.post("/api/instructors/{instructor_id}/set-password")
def set_instructor_password(instructor_id: int, data: dict, db: OrmSession = Depends(get_db)):
    """Direct password setting / updating for coach from instructor profile page."""
    instructor = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not instructor:
        raise HTTPException(status_code=404, detail="Instructor not found")
    password = data.get("password", "").strip()
    if not password or len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    
    email = (data.get("email") or instructor.email or "").strip().lower()
    if not email:
        safe_name = "".join(c for c in instructor.name.lower() if c.isalnum()) or "coach"
        email = f"{safe_name}{instructor.id}@aisurf.io"
        instructor.email = email
    else:
        instructor.email = email
    
    is_hc = bool(instructor.is_head_coach)
    sch_rec = None
    if instructor.school and instructor.school.lower().strip() != "individual / freelance coach":
        sch_rec = db.query(School).filter(func.lower(School.name) == instructor.school.lower().strip()).first()
    sch_id = sch_rec.id if sch_rec else None

    if instructor.user_id:
        user = db.query(User).filter(User.id == instructor.user_id).first()
        if user:
            # If changing email, check that the new email isn't already used by another coach
            clash_user = db.query(User).filter(func.lower(User.email) == email.lower(), User.id != user.id).first()
            if clash_user:
                clash_inst = db.query(Instructor).filter(Instructor.user_id == clash_user.id).first()
                detail_msg = f"Email '{email}' is already in use by Coach {clash_inst.name}." if clash_inst else f"Email '{email}' is already taken."
                raise HTTPException(status_code=400, detail=detail_msg)
            user.email = email
            user.name = instructor.name
            user.is_head_coach = is_hc
            user.school_name = instructor.school or user.school_name
            if sch_id:
                user.school_id = sch_id
            user.password_hash = hash_password(password)
            user.password_plain = password
            db.commit()
            return {"success": True, "message": "Password updated successfully! You can now log in with your email.", "email": email, "password_plain": password}
    
    existing_user = db.query(User).filter(func.lower(User.email) == email.lower()).first()
    if existing_user:
        # Check if this user account already belongs to a DIFFERENT instructor
        other_inst = db.query(Instructor).filter(Instructor.user_id == existing_user.id, Instructor.id != instructor.id).first()
        if other_inst:
            raise HTTPException(
                status_code=400,
                detail=f"Email '{email}' is already linked to Coach {other_inst.name} (ID: {other_inst.id}). Please use a distinct email address."
            )
        instructor.user_id = existing_user.id
        existing_user.role = "coach"
        existing_user.name = instructor.name
        existing_user.is_head_coach = is_hc
        existing_user.school_name = instructor.school or existing_user.school_name
        if sch_id:
            existing_user.school_id = sch_id
        existing_user.password_hash = hash_password(password)
        existing_user.password_plain = password
        db.commit()
        return {"success": True, "message": "Password updated successfully! You can now log in with your email.", "email": email, "password_plain": password}
    
    user = User(
        email=email.lower(),
        name=instructor.name,
        password_hash=hash_password(password),
        password_plain=password,
        role="coach",
        is_head_coach=is_hc,
        school_name=instructor.school,
        school_id=sch_id,
        auth_provider="email",
        approval_status="approved",
        created_by_school=True
    )
    db.add(user)
    db.flush()
    instructor.user_id = user.id
    db.commit()
    return {"success": True, "message": "Password set! You can now log in anytime with your email.", "email": email, "password_plain": password}


# ─── School Batch Invite Routes ─────────────────────────────────────────────

@app.post("/api/school-invites")
def create_school_invite(data: SchoolInviteCreate, db: OrmSession = Depends(get_db)):
    """Create a new batch/school registration invite link with a strict capacity count, locked course duration, and recipient nickname."""
    import secrets as _secrets
    school_name = data.school.strip() if data.school else ""
    capacity = max(1, int(data.max_count or 1))
    course_dur = (data.course_duration or "3 Days Course").strip()
    s_date = data.start_date.strip() if data.start_date and data.start_date.strip() else None
    s_time = data.session_time.strip() if data.session_time and data.session_time.strip() else None
    nickname = (data.nickname or "").strip()
    code = f"inv_{_secrets.token_urlsafe(12)}"

    invite = SchoolInviteLink(
        code=code,
        school=school_name,
        nickname=nickname,
        max_count=capacity,
        course_duration=course_dur,
        start_date=s_date,
        session_time=s_time,
        used_count=0,
        is_active=True
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    return {
        "status": "success",
        "code": invite.code,
        "school": invite.school,
        "nickname": getattr(invite, 'nickname', '') or "",
        "max_count": invite.max_count,
        "locked_guests": max(0, invite.max_count - 1),
        "used_count": invite.used_count,
        "course_duration": invite.course_duration or "3 Days Course",
        "start_date": invite.start_date or None,
        "session_time": invite.session_time or None,
        "remaining": invite.max_count - invite.used_count,
        "is_active": invite.is_active,
        "created_at": invite.created_at.isoformat() if invite.created_at else ""
    }


@app.patch("/api/school-invites/{code}")
def update_school_invite(code: str, data: SchoolInviteUpdate, db: OrmSession = Depends(get_db)):
    """Update invite link recipient nickname."""
    invite = db.query(SchoolInviteLink).filter(SchoolInviteLink.code == code.strip()).first()
    if not invite:
        raise HTTPException(status_code=404, detail="Invite link not found")
    if data.nickname is not None:
        invite.nickname = data.nickname.strip()
    db.commit()
    db.refresh(invite)
    return {
        "status": "success",
        "code": invite.code,
        "nickname": getattr(invite, 'nickname', '') or ""
    }


@app.get("/api/school-invites")
def list_school_invites(school: Optional[str] = None, db: OrmSession = Depends(get_db)):
    """List school invite links, optionally filtered by school."""
    query = db.query(SchoolInviteLink)
    if school:
        query = query.filter(func.lower(SchoolInviteLink.school) == school.lower().strip())
    invites = query.order_by(SchoolInviteLink.created_at.desc()).limit(100).all()
    res = []
    for inv in invites:
        rem = max(0, inv.max_count - inv.used_count)
        is_active = inv.is_active and (inv.used_count == 0) and (rem > 0)
        res.append({
            "id": inv.id,
            "code": inv.code,
            "school": inv.school,
            "nickname": getattr(inv, 'nickname', '') or "",
            "max_count": inv.max_count,
            "locked_guests": max(0, inv.max_count - 1),
            "used_count": inv.used_count,
            "course_duration": getattr(inv, 'course_duration', None) or "3 Days Course",
            "start_date": getattr(inv, 'start_date', None) or None,
            "session_time": getattr(inv, 'session_time', None) or None,
            "remaining": rem,
            "is_active": is_active,
            "created_at": inv.created_at.isoformat() if inv.created_at else ""
        })
    return res


@app.get("/api/school-invites/{code}")
def get_school_invite(code: str, db: OrmSession = Depends(get_db)):
    """Retrieve and validate a school invite link by code."""
    invite = db.query(SchoolInviteLink).filter(SchoolInviteLink.code == code.strip()).first()
    if not invite:
        return {"valid": False, "detail": "Invite link not found or has been revoked."}

    # Invite is single-use: 1 primary email registration with accompanying guests
    if invite.used_count > 0 or not invite.is_active:
        return {
            "valid": False,
            "code": invite.code,
            "school": invite.school,
            "nickname": getattr(invite, 'nickname', '') or "",
            "max_count": invite.max_count,
            "locked_guests": max(0, invite.max_count - 1),
            "used_count": invite.used_count,
            "remaining": 0,
            "is_active": False,
            "detail": "This invite link has already been used. Each invite link is valid for 1 primary account registration only."
        }

    locked_guests = max(0, invite.max_count - 1)
    return {
        "valid": True,
        "code": invite.code,
        "school": invite.school,
        "nickname": getattr(invite, 'nickname', '') or "",
        "max_count": invite.max_count,
        "locked_guests": locked_guests,
        "used_count": invite.used_count,
        "course_duration": getattr(invite, 'course_duration', None) or "3 Days Course",
        "start_date": getattr(invite, 'start_date', None) or None,
        "session_time": getattr(invite, 'session_time', None) or None,
        "remaining": invite.max_count,
        "is_active": True,
        "detail": "Invite link is valid"
    }



@app.post("/api/students/{student_id}/approve")
def approve_student(student_id: int, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    student.approval_status = "approved"
    if not student.start_date:
        student.start_date = datetime.now().strftime("%Y-%m-%d")
    if not student.end_date and student.start_date:
        total_days = 3
        for token in (student.course_duration or "3 Days Course").split():
            if token.isdigit():
                total_days = int(token)
                break
        try:
            st_dt = datetime.strptime(student.start_date[:10], "%Y-%m-%d")
            student.end_date = (st_dt + timedelta(days=total_days - 1)).strftime("%Y-%m-%d")
        except Exception:
            student.end_date = student.start_date
    if student.user_rel:
        student.user_rel.approval_status = "approved"
        if student.school and not getattr(student.user_rel, "school_name", None):
            student.user_rel.school_name = student.school
        if student.name and not getattr(student.user_rel, "name", None):
            student.user_rel.name = student.name
    if student.email:
        u = db.query(User).filter(func.lower(User.email) == student.email.lower()).first()
        if u:
            u.approval_status = "approved"
            if student.school and not getattr(u, "school_name", None):
                u.school_name = student.school
            if student.name and not getattr(u, "name", None):
                u.name = student.name
    db.commit()
    db.refresh(student)
    return {"status": "success", "message": f"Student {student.name} approved", "student": student_to_dict(student)}


class ApproveEmailData(BaseModel):
    email: str
    name: Optional[str] = None
    school: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    course_duration: Optional[str] = None
    session_time: Optional[str] = None
    level: Optional[str] = None
    swimming_ability: Optional[str] = None
    whatsapp_number: Optional[str] = None


@app.post("/api/students/approve-by-email")
def approve_student_by_email(data: ApproveEmailData, db: OrmSession = Depends(get_db)):
    email_clean = (data.email or "").strip().lower()
    if not email_clean:
        raise HTTPException(status_code=400, detail="Email is required")
    
    st_count = 0
    students = db.query(Student).filter(func.lower(Student.email) == email_clean).all()
    for s in students:
        s.approval_status = "approved"
        if not s.start_date:
            s.start_date = data.start_date or datetime.now().strftime("%Y-%m-%d")
        elif data.start_date:
            s.start_date = data.start_date

        cd = data.course_duration or s.course_duration or "3 Days Course"
        s.course_duration = cd
        total_days = 3
        for token in cd.split():
            if token.isdigit():
                total_days = int(token)
                break
        if not s.end_date or data.end_date or data.course_duration:
            try:
                base_st = s.start_date[:10] if s.start_date else datetime.now().strftime("%Y-%m-%d")
                st_dt = datetime.strptime(base_st, "%Y-%m-%d")
                s.end_date = (st_dt + timedelta(days=total_days - 1)).strftime("%Y-%m-%d")
            except Exception:
                s.end_date = s.start_date

        if data.school and (not s.school or s.school.strip() == ""):
            s.school = data.school.strip()
        if data.name and (not s.name or s.name.lower() == email_clean.split("@")[0].lower() or s.name.strip() in ["Registered Surfer", "Student"]):
            s.name = data.name.strip()
        if data.session_time and not s.session_time:
            s.session_time = data.session_time
        if data.swimming_ability:
            s.swimming_ability = data.swimming_ability
        if data.level:
            s.level = data.level
        if data.whatsapp_number and not s.whatsapp_number:
            s.whatsapp_number = data.whatsapp_number
        st_count += 1
    
    users = db.query(User).filter(func.lower(User.email) == email_clean).all()
    for u in users:
        u.approval_status = "approved"
        if data.name and (not getattr(u, "name", None) or u.name == ""):
            u.name = data.name.strip()
        if data.school and (not getattr(u, "school_name", None) or u.school_name == ""):
            u.school_name = data.school.strip()
        # If user is athlete and has no student record, auto-create student record
        if u.role == "athlete" and not u.student and st_count == 0:
            target_st_name = data.name or getattr(u, "name", None) or u.email.split("@")[0].capitalize()
            target_st_school = data.school or getattr(u, "school_name", "") or ""
            start_d = data.start_date or datetime.now().strftime("%Y-%m-%d")
            cd = data.course_duration or "3 Days Course"
            total_days = 3
            for token in cd.split():
                if token.isdigit():
                    total_days = int(token)
                    break
            end_d = data.end_date
            if not end_d:
                try:
                    st_dt = datetime.strptime(start_d[:10], "%Y-%m-%d")
                    end_d = (st_dt + timedelta(days=total_days - 1)).strftime("%Y-%m-%d")
                except Exception:
                    end_d = start_d
            new_st = Student(
                user_id=u.id,
                name=target_st_name,
                email=u.email,
                level=data.level or "Beginner",
                approval_status="approved",
                school=target_st_school,
                start_date=start_d,
                end_date=end_d,
                course_duration=cd,
                session_time=data.session_time or "06:30 AM - 08:30 AM",
                swimming_ability=data.swimming_ability or "Swimmer",
                whatsapp_number=data.whatsapp_number or getattr(u, "phone", "") or ""
            )
            db.add(new_st)
            st_count += 1

    db.commit()
    return {"status": "success", "message": f"Approved {email_clean}", "updated_students": st_count}


@app.get("/api/auth/check-approval")
def check_approval(email: str, db: OrmSession = Depends(get_db)):
    email_clean = (email or "").strip().lower()
    if not email_clean:
        return {"email": email, "status": "approved", "is_approved": True}
        
    user = db.query(User).filter(func.lower(User.email) == email_clean).first()
    student = db.query(Student).filter(func.lower(Student.email) == email_clean).first()
    instructor = db.query(Instructor).filter(func.lower(Instructor.email) == email_clean).first()

    u_stat = getattr(user, "approval_status", None) if user else None
    s_stat = getattr(student, "approval_status", None) if student else None
    i_stat = getattr(instructor, "approval_status", None) if instructor else None

    # If explicitly pending in user, student, or instructor table
    if u_stat == "pending" or s_stat == "pending" or i_stat == "pending":
        is_approved = False
    elif u_stat == "approved" or s_stat == "approved" or i_stat == "approved":
        is_approved = True
    else:
        # Default fallback for users created earlier or via direct student list
        is_approved = True

    return {
        "email": email_clean,
        "status": "approved" if is_approved else "pending",
        "is_approved": is_approved,
        "student_id": student.id if student else (user.student.id if user and user.student else None),
        "instructor_id": instructor.id if instructor else (user.instructor.id if user and user.instructor else None)
    }


@app.post("/api/instructors/{instructor_id}/approve")
def approve_instructor(instructor_id: int, db: OrmSession = Depends(get_db)):
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")
    i.approval_status = "approved"
    i.is_active = True
    if i.user_rel:
        i.user_rel.approval_status = "approved"
        i.user_rel.is_active = True
    if i.email:
        u = db.query(User).filter(func.lower(User.email) == i.email.lower()).first()
        if u:
            u.approval_status = "approved"
            u.is_active = True
    db.commit()
    db.refresh(i)
    db.add(ActivityLog(text=f"Coach {i.name} was approved for {i.school or 'school'}", type="individual", school=i.school or ""))
    db.commit()
    return {"status": "success", "message": f"Coach {i.name} approved successfully", "instructor": instructor_to_dict(i)}


@app.post("/api/instructors/{instructor_id}/reject")
def reject_instructor(instructor_id: int, db: OrmSession = Depends(get_db)):
    i = db.query(Instructor).filter(Instructor.id == instructor_id).first()
    if not i:
        raise HTTPException(status_code=404, detail="Instructor not found")
    i.approval_status = "rejected"
    i.is_active = False
    if i.user_rel:
        i.user_rel.approval_status = "rejected"
        i.user_rel.is_active = False
    if i.email:
        u = db.query(User).filter(func.lower(User.email) == i.email.lower()).first()
        if u:
            u.approval_status = "rejected"
            u.is_active = False
    db.commit()
    db.refresh(i)
    db.add(ActivityLog(text=f"Coach {i.name} application was rejected by {i.school or 'school'}", type="individual", school=i.school or ""))
    db.commit()
    return {"status": "success", "message": f"Coach {i.name} rejected", "instructor": instructor_to_dict(i)}


@app.delete("/api/students/{student_id}")
def delete_student(student_id: int, db: OrmSession = Depends(get_db)):
    s = db.query(Student).filter(Student.id == student_id).first()
    if not s:
        s = db.query(Student).filter(Student.user_id == student_id).first()
    try:
        if s:
            target_id = s.id
            db.query(AttendanceRecord).filter(AttendanceRecord.student_id == target_id).delete()
            db.query(SurfSession).filter(SurfSession.student_id == target_id).delete()
            db.query(MockHeat).filter(MockHeat.student_id == target_id).delete()
            db.query(Badge).filter(Badge.student_id == target_id).delete()
            db.query(NutritionLog).filter(NutritionLog.student_id == target_id).delete()
            db.query(SCLog).filter(SCLog.student_id == target_id).delete()
            db.query(TechnicalLog).filter(TechnicalLog.student_id == target_id).delete()
            db.query(MentalLog).filter(MentalLog.student_id == target_id).delete()
            if s.user_id:
                db.query(User).filter(User.id == s.user_id).delete()
            elif s.email:
                db.query(User).filter(func.lower(User.email) == s.email.lower()).delete()
            db.delete(s)
            db.commit()
            return {"message": "Deleted"}
        
        u = db.query(User).filter(User.id == student_id).first()
        if u:
            st = db.query(Student).filter((Student.user_id == u.id) | (func.lower(Student.email) == (u.email or "").lower())).first()
            if st:
                db.query(AttendanceRecord).filter(AttendanceRecord.student_id == st.id).delete()
                db.query(SurfSession).filter(SurfSession.student_id == st.id).delete()
                db.query(MockHeat).filter(MockHeat.student_id == st.id).delete()
                db.query(Badge).filter(Badge.student_id == st.id).delete()
                db.query(NutritionLog).filter(NutritionLog.student_id == st.id).delete()
                db.query(SCLog).filter(SCLog.student_id == st.id).delete()
                db.query(TechnicalLog).filter(TechnicalLog.student_id == st.id).delete()
                db.query(MentalLog).filter(MentalLog.student_id == st.id).delete()
                db.delete(st)
            db.delete(u)
            db.commit()
            return {"message": "Deleted"}
    except Exception as e:
        db.rollback()
        print(f"Error deleting student {student_id}: {e}")
        try:
            if s: db.delete(s); db.commit()
        except Exception:
            db.rollback()
    return {"message": "Deleted"}


# ─── Sessions ─────────────────────────────────────────────────────────────────

@app.get("/api/sessions")
def get_sessions(
    school: Optional[str] = None,
    student_id: Optional[int] = None,
    instructor_id: Optional[int] = None,
    limit: Optional[int] = None,
    db: OrmSession = Depends(get_db),
    auth: Dict[str, Any] = Depends(require_auth)
):
    try:
        if auth.get("is_student"):
            own_sid = auth.get("student_id")
            if not own_sid:
                return []
            if student_id and int(student_id) != int(own_sid):
                raise HTTPException(status_code=403, detail="Access denied")
            student_id = int(own_sid)
        elif not auth.get("is_superadmin") and school:
            _assert_school_access(auth, school)
        elif not auth.get("is_superadmin") and instructor_id:
            inst_obj = db.query(Instructor).filter(Instructor.id == instructor_id).first()
            if not inst_obj:
                raise HTTPException(status_code=404, detail="Instructor not found")
            _assert_school_access(auth, inst_obj.school)
        school_clean = (school or "").lower().strip()
        if not school_clean and not student_id and not instructor_id:
            return []
        if school_clean == "none":
            return []
        query = db.query(SurfSession).order_by(SurfSession.id.desc())
        if student_id:
            st_obj = db.query(Student).filter(Student.id == student_id).first()
            if st_obj and not auth.get("is_superadmin") and not auth.get("is_student"):
                _assert_student_access(auth, st_obj)
            if st_obj and st_obj.name:
                st_name_low = st_obj.name.lower().strip()
                st_sch_low = (st_obj.school or "").lower().strip()
                if st_sch_low:
                    same_school_sids = db.query(Student.id).filter(func.lower(func.trim(Student.school)) == st_sch_low)
                    query = query.filter(
                        or_(
                            SurfSession.student_id == student_id,
                            and_(
                                SurfSession.student_id.in_(same_school_sids),
                                or_(
                                    func.lower(SurfSession.student_name) == st_name_low,
                                    func.lower(SurfSession.guest_name) == st_name_low
                                )
                            )
                        )
                    )
                else:
                    query = query.filter(SurfSession.student_id == student_id)
            else:
                query = query.filter(SurfSession.student_id == student_id)
        if instructor_id:
            query = query.filter(SurfSession.instructor_id == instructor_id)
        if school and school.lower().strip() not in ["all", "superadmin", "super admin"]:
            clean_sch = school.lower().strip()
            query = query.outerjoin(Student, SurfSession.student_id == Student.id)\
                         .outerjoin(Instructor, SurfSession.instructor_id == Instructor.id)\
                         .filter(or_(func.lower(Student.school) == clean_sch, func.lower(Instructor.school) == clean_sch))
        if limit and limit > 0:
            query = query.limit(limit)
        sessions = query.all()
        return [session_to_dict(s, db=db) for s in sessions]
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in get_sessions: {e}")
        return []


@app.get("/api/sessions/{session_id}")
def get_session(session_id: int, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    s = db.query(SurfSession).filter(SurfSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found")
    if auth.get("is_student"):
        if s.student_id != auth.get("student_id"):
            raise HTTPException(status_code=403, detail="Access denied")
    elif not auth.get("is_superadmin"):
        st_obj = db.query(Student).filter(Student.id == s.student_id).first() if s.student_id else None
        inst_obj = db.query(Instructor).filter(Instructor.id == s.instructor_id).first() if s.instructor_id else None
        target_school = (st_obj.school if st_obj and st_obj.school else (inst_obj.school if inst_obj and inst_obj.school else ""))
        _assert_school_access(auth, target_school)
    return session_to_dict(s, db=db)


@app.post("/api/sessions")
def create_session(data: SessionCreate, db: OrmSession = Depends(get_db)):
    student = db.query(Student).filter(Student.id == data.student_id).first()
    instructor = db.query(Instructor).filter(Instructor.id == data.instructor_id).first()
    if student:
        if not student.instructor_id:
            student.instructor_id = data.instructor_id
        if data.time:
            student.session_time = data.time
    inst_ids = data.instructor_ids if data.instructor_ids else ([data.instructor_id] if data.instructor_id else [])
    resolved_student_name = data.student_name or (student.name if student else "Unknown")
    session = SurfSession(
        date=data.date, time=data.time, duration_mins=data.duration_mins,
        student_id=data.student_id, instructor_id=data.instructor_id,
        instructor_ids=json.dumps(inst_ids),
        student_name=resolved_student_name,
        guest_name=data.guest_name or "",
        location=data.location, condition=data.condition,
        type=data.type, status=data.status or "Upcoming",
        notes=data.notes or "",
        video_url=data.video_url or "",
        image_url=data.image_url or "",
        group_name=data.group_name or "",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    student_name = student.name if student else "Unknown"
    instructor_name = instructor.name if instructor else "Unknown"
    session_school = (student.school if student and student.school else (instructor.school if instructor and instructor.school else ""))
    db.add(ActivityLog(
        text=f"{student_name} session with {instructor_name} scheduled at {data.location}",
        type="session",
        school=session_school
    ))
    db.commit()
    return session_to_dict(session, db=db)


@app.post("/api/sessions/bulk")
def create_sessions_bulk(data: SessionBulkCreate, db: OrmSession = Depends(get_db)):
    instructor = db.query(Instructor).filter(Instructor.id == data.instructor_id).first()
    instructor_name = instructor.name if instructor else "Coach"
    created = []
    student_names = []
    bulk_inst_ids = data.instructor_ids if data.instructor_ids else ([data.instructor_id] if data.instructor_id else [])
    bulk_inst_ids_str = json.dumps(bulk_inst_ids)
    clean_date_low = (data.date or "").strip().lower()
    clean_group_low = (data.group_name or "").strip().lower()
    seen_batch_keys = set()
    
    if data.students_data and len(data.students_data) > 0:
        for item in data.students_data:
            sid = item.get("student_id")
            s_name = item.get("student_name")
            g_name = (item.get("guest_name") or "").strip()
            is_guest = bool(item.get("is_guest") or g_name)
            g_key = g_name.lower() if is_guest else ""
            batch_key = (sid, is_guest, g_key if is_guest else (s_name or "").strip().lower())
            if batch_key in seen_batch_keys:
                continue
            seen_batch_keys.add(batch_key)
            st = db.query(Student).filter(Student.id == sid).first() if sid else None
            resolved_name = s_name or (st.name if st else "Student")
            student_names.append(resolved_name)
            if st:
                if data.instructor_id:
                    st.instructor_id = data.instructor_id
                if data.time:
                    st.session_time = data.time
            # Remove any Slot Confirmed placeholder on this date for this student/guest when publishing a real group
            if sid and (data.group_name or "").strip() != "Slot Confirmed":
                q_slot_ph = db.query(SurfSession).filter(
                    SurfSession.student_id == sid,
                    func.lower(SurfSession.date) == clean_date_low,
                    SurfSession.group_name == "Slot Confirmed"
                )
                if is_guest and g_name:
                    q_slot_ph = q_slot_ph.filter(func.lower(SurfSession.guest_name) == g_key)
                else:
                    q_slot_ph = q_slot_ph.filter((SurfSession.guest_name == None) | (SurfSession.guest_name == ""))
                q_slot_ph.delete(synchronize_session=False)
            # Prevent duplicate row in the same date + group for the same student/guest
            existing_dup = None
            if sid and clean_date_low and clean_group_low:
                q_dup = db.query(SurfSession).filter(
                    SurfSession.student_id == sid,
                    func.lower(SurfSession.date) == clean_date_low,
                    func.lower(SurfSession.group_name) == clean_group_low,
                )
                if is_guest and g_name:
                    q_dup = q_dup.filter(func.lower(SurfSession.guest_name) == g_key)
                else:
                    q_dup = q_dup.filter((SurfSession.guest_name == None) | (SurfSession.guest_name == ""))
                existing_dup = q_dup.first()
            if existing_dup:
                existing_dup.time = data.time
                existing_dup.duration_mins = data.duration_mins
                existing_dup.instructor_id = data.instructor_id
                existing_dup.instructor_ids = bulk_inst_ids_str
                existing_dup.location = data.location
                existing_dup.condition = data.condition
                existing_dup.type = data.type
                existing_dup.status = data.status or existing_dup.status or "Upcoming"
                existing_dup.notes = data.notes or existing_dup.notes or ""
                if is_guest and g_name:
                    existing_dup.guest_name = g_name
                created.append(existing_dup)
                continue
            session = SurfSession(
                date=data.date, time=data.time, duration_mins=data.duration_mins,
                student_id=sid, instructor_id=data.instructor_id,
                instructor_ids=bulk_inst_ids_str,
                student_name=resolved_name,
                guest_name=g_name or (resolved_name if is_guest else ""),
                location=data.location, condition=data.condition,
                type=data.type, status=data.status or "Upcoming",
                notes=data.notes or "",
                video_url=data.video_url or "",
                image_url=data.image_url or "",
                group_name=data.group_name or "",
            )
            db.add(session)
            created.append(session)
    else:
        for sid in data.student_ids:
            batch_key = (sid, False, "")
            if batch_key in seen_batch_keys:
                continue
            seen_batch_keys.add(batch_key)
            st = db.query(Student).filter(Student.id == sid).first()
            resolved_name = st.name if st else "Student"
            if st:
                student_names.append(st.name)
                if not st.instructor_id:
                    st.instructor_id = data.instructor_id
                if data.time:
                    st.session_time = data.time
            if sid and (data.group_name or "").strip() != "Slot Confirmed":
                db.query(SurfSession).filter(
                    SurfSession.student_id == sid,
                    func.lower(SurfSession.date) == clean_date_low,
                    SurfSession.group_name == "Slot Confirmed",
                    (SurfSession.guest_name == None) | (SurfSession.guest_name == "")
                ).delete(synchronize_session=False)
            existing_dup = None
            if sid and clean_date_low and clean_group_low:
                existing_dup = db.query(SurfSession).filter(
                    SurfSession.student_id == sid,
                    func.lower(SurfSession.date) == clean_date_low,
                    func.lower(SurfSession.group_name) == clean_group_low,
                    (SurfSession.guest_name == None) | (SurfSession.guest_name == "")
                ).first()
            if existing_dup:
                existing_dup.time = data.time
                existing_dup.duration_mins = data.duration_mins
                existing_dup.instructor_id = data.instructor_id
                existing_dup.instructor_ids = bulk_inst_ids_str
                existing_dup.location = data.location
                existing_dup.condition = data.condition
                existing_dup.type = data.type
                existing_dup.status = data.status or existing_dup.status or "Upcoming"
                existing_dup.notes = data.notes or existing_dup.notes or ""
                created.append(existing_dup)
                continue
            session = SurfSession(
                date=data.date, time=data.time, duration_mins=data.duration_mins,
                student_id=sid, instructor_id=data.instructor_id,
                instructor_ids=bulk_inst_ids_str,
                student_name=resolved_name,
                guest_name="",
                location=data.location, condition=data.condition,
                type=data.type, status=data.status or "Upcoming",
                notes=data.notes or "",
                video_url=data.video_url or "",
                image_url=data.image_url or "",
                group_name=data.group_name or "",
            )
            db.add(session)
            created.append(session)
    db.commit()
    for s in created:
        db.refresh(s)
    
    count = len(created)
    names_summary = ", ".join(student_names[:3]) + (f" and {count - 3} more" if count > 3 else "")
    bulk_inst_school = instructor.school if instructor and instructor.school else ""
    first_st = db.query(Student).filter(Student.id == data.student_ids[0]).first() if data.student_ids else None
    bulk_session_school = first_st.school if first_st and first_st.school else bulk_inst_school
    db.add(ActivityLog(
        text=f"Group Session for {count} student(s) ({names_summary}) with {instructor_name} scheduled at {data.location} ({data.time})",
        type="session",
        school=bulk_session_school
    ))
    db.commit()
    return [session_to_dict(s, db=db) for s in created]


@app.post("/api/sessions/confirm-slots")
def confirm_slot_schedule(data: ConfirmSlotsRequest, db: OrmSession = Depends(get_db)):
    clean_date = (data.date or "").strip()
    if not clean_date:
        raise HTTPException(status_code=400, detail="Session date is required")

    confirmed_count = 0
    updated_sessions = []
    all_target_student_ids = set()

    for alloc in data.slot_allocations:
        slot_time = (alloc.time or "").strip()
        dur = alloc.duration_mins or 120
        loc = alloc.location or data.location or "Main Beach"

        if alloc.students_data and len(alloc.students_data) > 0:
            for item in alloc.students_data:
                sid = item.get("student_id")
                if not sid:
                    continue
                try:
                    sid = int(sid)
                except (ValueError, TypeError):
                    continue
                g_name = (item.get("guest_name") or "").strip()
                is_guest = bool(item.get("is_guest") or g_name)
                s_name = (item.get("student_name") or "").strip()

                all_target_student_ids.add(sid)
                student = db.query(Student).filter(Student.id == sid).first()
                if not student:
                    continue

                if not is_guest:
                    student.session_time = slot_time

                resolved_name = s_name or student.name

                q_existing = db.query(SurfSession).filter(
                    SurfSession.student_id == sid,
                    func.lower(SurfSession.date) == clean_date.lower(),
                    SurfSession.status.in_(["Upcoming", "Pending for Review", "Scheduled"])
                )
                if is_guest and g_name:
                    q_existing = q_existing.filter(func.lower(SurfSession.guest_name) == g_name.lower())
                else:
                    q_existing = q_existing.filter((SurfSession.guest_name == None) | (SurfSession.guest_name == ""))
                existing_sess = q_existing.first()

                if existing_sess:
                    existing_sess.time = slot_time
                    existing_sess.duration_mins = dur
                    existing_sess.location = loc
                    if not existing_sess.group_name or existing_sess.group_name in ["", "Slot Confirmed", "Unassigned"]:
                        existing_sess.group_name = "Slot Confirmed"
                        existing_sess.notes = f"Slot Confirmed ({slot_time}) - Beach briefing & groups on spot"
                    if is_guest and g_name:
                        existing_sess.guest_name = g_name
                    updated_sessions.append(existing_sess)
                    confirmed_count += 1
                else:
                    new_sess = SurfSession(
                        date=clean_date,
                        time=slot_time,
                        duration_mins=dur,
                        student_id=sid,
                        student_name=resolved_name,
                        guest_name=g_name if is_guest else "",
                        instructor_id=None,
                        instructor_ids="[]",
                        location=loc,
                        condition="Moderate",
                        type=student.level or "Beginner",
                        status="Upcoming",
                        group_name="Slot Confirmed",
                        notes=f"Slot Confirmed ({slot_time}) - Beach briefing & groups on spot"
                    )
                    db.add(new_sess)
                    updated_sessions.append(new_sess)
                    confirmed_count += 1
        else:
            for sid in alloc.student_ids:
                all_target_student_ids.add(sid)
                student = db.query(Student).filter(Student.id == sid).first()
                if not student:
                    continue

                # Update student's expected/active session time
                student.session_time = slot_time

                # Check if student already has an upcoming session on this date
                existing_sess = db.query(SurfSession).filter(
                    SurfSession.student_id == sid,
                    func.lower(SurfSession.date) == clean_date.lower(),
                    SurfSession.status.in_(["Upcoming", "Pending for Review", "Scheduled"]),
                    (SurfSession.guest_name == None) | (SurfSession.guest_name == "")
                ).first()

                if existing_sess:
                    existing_sess.time = slot_time
                    existing_sess.duration_mins = dur
                    existing_sess.location = loc
                    if not existing_sess.group_name or existing_sess.group_name in ["", "Slot Confirmed", "Unassigned"]:
                        existing_sess.group_name = "Slot Confirmed"
                        existing_sess.notes = f"Slot Confirmed ({slot_time}) - Beach briefing & groups on spot"
                    updated_sessions.append(existing_sess)
                    confirmed_count += 1
                else:
                    new_sess = SurfSession(
                        date=clean_date,
                        time=slot_time,
                        duration_mins=dur,
                        student_id=sid,
                        student_name=student.name,
                        guest_name="",
                        instructor_id=None,
                        instructor_ids="[]",
                        location=loc,
                        condition="Moderate",
                        type=student.level or "Beginner",
                        status="Upcoming",
                        group_name="Slot Confirmed",
                        notes=f"Slot Confirmed ({slot_time}) - Beach briefing & groups on spot"
                    )
                    db.add(new_sess)
                    updated_sessions.append(new_sess)
                    confirmed_count += 1

    db.commit()

    # Activity log
    log_school = data.school or ""
    if not log_school and all_target_student_ids:
        first_st = db.query(Student).filter(Student.id == list(all_target_student_ids)[0]).first()
        if first_st and first_st.school:
            log_school = first_st.school

    db.add(ActivityLog(
        text=f"Time slots confirmed for {confirmed_count} student(s) on {clean_date}",
        type="session",
        school=log_school
    ))
    db.commit()

    return {
        "success": True,
        "confirmed_count": confirmed_count,
        "date": clean_date,
        "message": f"Successfully confirmed slot schedule for {confirmed_count} student(s) on {clean_date}."
    }


@app.put("/api/sessions/{session_id}")
def update_session(session_id: int, data: SessionUpdate, db: OrmSession = Depends(get_db)):
    s = db.query(SurfSession).filter(SurfSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found")
    if data.date is not None:
        s.date = data.date
    if data.time is not None:
        s.time = data.time
        student = db.query(Student).filter(Student.id == s.student_id).first()
        if student:
            student.session_time = data.time
    if data.duration_mins is not None:
        s.duration_mins = data.duration_mins
    if data.student_id is not None:
        s.student_id = data.student_id
    if data.instructor_ids is not None:
        try:
            s.instructor_ids = json.dumps(data.instructor_ids)
        except Exception:
            pass
        if data.instructor_ids and not data.instructor_id:
            s.instructor_id = data.instructor_ids[0]
    if data.instructor_id is not None:
        s.instructor_id = data.instructor_id
        student = db.query(Student).filter(Student.id == s.student_id).first()
        if student:
            student.instructor_id = data.instructor_id
    if data.location is not None:
        s.location = data.location
    if data.condition is not None:
        s.condition = data.condition
    if data.type is not None:
        s.type = data.type
    if data.level is not None:
        s.type = data.level
        if getattr(s, "guest_name", None) and s.guest_name.strip() and s.student_rel and s.student_rel.guests_details:
            try:
                raw_g = s.student_rel.guests_details
                g_list = json.loads(raw_g) if isinstance(raw_g, str) else raw_g
                if isinstance(g_list, list):
                    for gd in g_list:
                        if isinstance(gd, dict) and gd.get("name", "").strip().lower() == s.guest_name.strip().lower():
                            gd["level"] = data.level
                            break
                    s.student_rel.guests_details = json.dumps(g_list)
            except Exception:
                pass
        elif s.student_id and not (getattr(s, "guest_name", None) and s.guest_name.strip()):
            stud = db.query(Student).filter(Student.id == s.student_id).first()
            if stud:
                stud.level = data.level
                lvl_key = (data.level or "").lower().strip()
                badge_name = LEVEL_TO_BADGE_MAP.get(lvl_key, "WHITE")
                rank = BADGE_ORDER.index(badge_name) + 1 if badge_name in BADGE_ORDER else 1
                db.query(Badge).filter(Badge.student_id == stud.id).delete()
                for b_name in BADGE_ORDER[:rank]:
                    db.add(Badge(student_id=stud.id, badge_level=b_name))
    if data.status is not None:
        s.status = data.status
    if data.notes is not None:
        s.notes = data.notes
    elif data.instructor is not None:
        if not s.notes:
            s.notes = f"{s.group_name or 'Group'} ({s.time or ''}) - Coaches: {data.instructor}"
        elif "Coaches:" in s.notes:
            import re
            s.notes = re.sub(r"Coaches:\s*[^-\n]+", f"Coaches: {data.instructor}", s.notes)
    if data.video_url is not None:
        s.video_url = data.video_url
    if data.image_url is not None:
        s.image_url = data.image_url
    if data.group_name is not None:
        s.group_name = data.group_name
        if data.group_name == "Slot Confirmed":
            s.instructor_id = None
            s.instructor_ids = "[]"
    if data.attendance is not None:
        s.attendance = data.attendance
    if data.student_name is not None:
        s.student_name = data.student_name
    if data.guest_name is not None:
        s.guest_name = data.guest_name

    db.commit()
    db.refresh(s)
    return session_to_dict(s, db=db)


class SessionAttendanceUpdate(BaseModel):
    attendance: str # "Present" / "Absent" / ""


@app.patch("/api/sessions/{session_id}/attendance")
def patch_session_attendance(session_id: int, data: SessionAttendanceUpdate, db: OrmSession = Depends(get_db)):
    s = db.query(SurfSession).filter(SurfSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found")
    status_val = (data.attendance or "").strip()
    s.attendance = status_val
    db.commit()
    db.refresh(s)
    return session_to_dict(s, db=db)


class BulkSessionAttendanceItem(BaseModel):
    session_id: int
    attendance: str


class BulkSessionAttendanceRequest(BaseModel):
    items: List[BulkSessionAttendanceItem]


@app.post("/api/sessions/bulk-attendance")
def bulk_session_attendance(payload: BulkSessionAttendanceRequest, db: OrmSession = Depends(get_db)):
    results = []
    for item in payload.items:
        s = db.query(SurfSession).filter(SurfSession.id == item.session_id).first()
        if s:
            s.attendance = item.attendance or ""
            results.append({"session_id": s.id, "attendance": s.attendance})
    db.commit()
    return {"message": f"Updated attendance for {len(results)} sessions", "results": results}


@app.delete("/api/sessions/{session_id}")
def delete_session(session_id: int, db: OrmSession = Depends(get_db)):
    s = db.query(SurfSession).filter(SurfSession.id == session_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Session not found")
    sid = s.student_id
    db.delete(s)
    db.commit()
    if sid:
        remaining = db.query(SurfSession).filter(SurfSession.student_id == sid, SurfSession.status.in_(["Upcoming", "Scheduled"])).first()
        student = db.query(Student).filter(Student.id == sid).first()
        if student:
            student.session_time = remaining.time if remaining else None
            db.commit()
    return {"message": "Deleted"}


# ─── Session Slots Configuration (Database Synced across all Devices) ─────────

def _get_custom_dates_list(db: OrmSession, school_id: Optional[int], clean_name: Optional[str]) -> List[str]:
    if clean_name and not school_id and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        sch_obj = db.query(School).filter(func.lower(School.name) == clean_name.lower()).first()
        if sch_obj:
            school_id = sch_obj.id

    custom_dates_query = db.query(SchoolSlotConfig.slot_date).filter(
        SchoolSlotConfig.slot_date != None,
        SchoolSlotConfig.slot_date != ""
    )
    if school_id:
        custom_dates_query = custom_dates_query.filter(SchoolSlotConfig.school_id == school_id)
    elif clean_name and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        custom_dates_query = custom_dates_query.filter(func.lower(SchoolSlotConfig.school_name) == clean_name.lower())
    else:
        return []
    return [r[0] for r in custom_dates_query.distinct().all() if r[0]]


@app.get("/api/session-slots/custom-dates")
def get_custom_slot_dates(
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    db: OrmSession = Depends(get_db)
):
    clean_name = school_name.strip() if school_name else None
    dates = _get_custom_dates_list(db, school_id, clean_name)
    return {"status": "success", "custom_dates": dates}


@app.get("/api/session-slots")
def get_session_slots(
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    date: Optional[str] = None,
    db: OrmSession = Depends(get_db)
):
    clean_name = school_name.strip() if school_name else None
    target_date = date.strip() if date and date.strip() else None

    # Resolve school_id from school_name if missing
    if clean_name and not school_id and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        sch_obj = db.query(School).filter(func.lower(School.name) == clean_name.lower()).first()
        if sch_obj:
            school_id = sch_obj.id

    cfg = None
    is_custom_date = False

    # 1. If date is requested, find date-specific custom config strictly for THIS school
    if target_date:
        query_date = db.query(SchoolSlotConfig).filter(SchoolSlotConfig.slot_date == target_date)
        if school_id:
            cfg = query_date.filter(SchoolSlotConfig.school_id == school_id).first()
        if not cfg and clean_name and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
            cfg = query_date.filter(func.lower(SchoolSlotConfig.school_name) == clean_name.lower()).first()
        if cfg:
            is_custom_date = True

    # 2. Master Default strictly for THIS school (slot_date IS NULL or empty)
    if not cfg:
        query_default = db.query(SchoolSlotConfig).filter(
            or_(SchoolSlotConfig.slot_date == None, SchoolSlotConfig.slot_date == "")
        )
        if school_id:
            cfg = query_default.filter(SchoolSlotConfig.school_id == school_id).first()
        if not cfg and clean_name and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
            cfg = query_default.filter(func.lower(SchoolSlotConfig.school_name) == clean_name.lower()).first()

    custom_dates = _get_custom_dates_list(db, school_id, clean_name)

    if cfg and cfg.slots_json:
        try:
            return {
                "status": "success",
                "school_id": cfg.school_id,
                "school_name": cfg.school_name,
                "date": cfg.slot_date,
                "is_custom_date": is_custom_date,
                "custom_dates": custom_dates,
                "slots": json.loads(cfg.slots_json),
                "settings": json.loads(cfg.settings_json or "{}"),
                "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None
            }
        except Exception as e:
            print("Error parsing slots_json:", e)

    return {
        "status": "not_found",
        "date": target_date,
        "is_custom_date": False,
        "custom_dates": custom_dates,
        "slots": [],
        "settings": {},
        "updated_at": None
    }


@app.post("/api/session-slots")
def save_session_slots(
    data: SaveSlotsRequest,
    db: OrmSession = Depends(get_db)
):
    clean_name = data.school_name.strip() if data.school_name else None
    target_date = data.date.strip() if data.date and data.date.strip() else None

    # Resolve school_id from school_name if missing
    eff_school_id = data.school_id
    if clean_name and not eff_school_id and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        sch_obj = db.query(School).filter(func.lower(School.name) == clean_name.lower()).first()
        if sch_obj:
            eff_school_id = sch_obj.id

    if eff_school_id and not clean_name:
        sch_obj = db.query(School).filter(School.id == eff_school_id).first()
        if sch_obj:
            clean_name = sch_obj.name

    # Find existing config strictly for THIS school and date (or master default if date is None)
    if target_date:
        query = db.query(SchoolSlotConfig).filter(SchoolSlotConfig.slot_date == target_date)
    else:
        query = db.query(SchoolSlotConfig).filter(
            or_(SchoolSlotConfig.slot_date == None, SchoolSlotConfig.slot_date == "")
        )

    cfg = None
    if eff_school_id:
        cfg = query.filter(SchoolSlotConfig.school_id == eff_school_id).first()
    if not cfg and clean_name and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        cfg = query.filter(func.lower(SchoolSlotConfig.school_name) == clean_name.lower()).first()

    slots_str = json.dumps(data.slots)
    settings_str = json.dumps(data.settings or {})

    # If NOT found for THIS school, ALWAYS insert a new record for THIS school!
    # NEVER overwrite another school's row!
    if not cfg:
        cfg = SchoolSlotConfig(
            school_id=eff_school_id,
            school_name=clean_name,
            slot_date=target_date,
            slots_json=slots_str,
            settings_json=settings_str,
            updated_at=datetime.utcnow()
        )
        db.add(cfg)
    else:
        if eff_school_id:
            cfg.school_id = eff_school_id
        if clean_name and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
            cfg.school_name = clean_name
        cfg.slot_date = target_date
        cfg.slots_json = slots_str
        if data.settings is not None:
            cfg.settings_json = settings_str
        cfg.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(cfg)

    custom_dates = _get_custom_dates_list(db, eff_school_id, clean_name)
    return {
        "status": "success",
        "school_id": cfg.school_id,
        "school_name": cfg.school_name,
        "date": cfg.slot_date,
        "is_custom_date": bool(cfg.slot_date),
        "custom_dates": custom_dates,
        "slots": data.slots,
        "settings": data.settings or {},
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None
    }


@app.delete("/api/session-slots")
def delete_session_slots_override(
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    date: Optional[str] = None,
    db: OrmSession = Depends(get_db)
):
    if not date or not date.strip():
        raise HTTPException(status_code=400, detail="date parameter is required to delete a custom date override.")

    clean_name = school_name.strip() if school_name else None
    target_date = date.strip()

    if clean_name and not school_id and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        sch_obj = db.query(School).filter(func.lower(School.name) == clean_name.lower()).first()
        if sch_obj:
            school_id = sch_obj.id

    query = db.query(SchoolSlotConfig).filter(SchoolSlotConfig.slot_date == target_date)
    cfg = None
    if school_id:
        cfg = query.filter(SchoolSlotConfig.school_id == school_id).first()
    elif clean_name and clean_name.lower() not in ["all", "super admin", "school admin", "superadmin"]:
        cfg = query.filter(func.lower(SchoolSlotConfig.school_name) == clean_name.lower()).first()

    if cfg:
        db.delete(cfg)
        db.commit()
        custom_dates = _get_custom_dates_list(db, school_id, clean_name)
        return {
            "status": "success",
            "message": f"Custom slots for {target_date} deleted, reverted to default.",
            "custom_dates": custom_dates
        }

    custom_dates = _get_custom_dates_list(db, school_id, clean_name)
    return {
        "status": "not_found",
        "message": f"No custom override found for {target_date}.",
        "custom_dates": custom_dates
    }


# ─── Session Drafts ──────────────────────────────────────────────────────────

@app.get("/api/session-drafts")
def get_session_draft(
    date: str,
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    db: OrmSession = Depends(get_db)
):
    if not date or not date.strip():
        raise HTTPException(status_code=400, detail="date parameter is required.")

    clean_date = date.strip()
    clean_name = school_name.strip() if school_name else None

    query = db.query(SessionDraft).filter(SessionDraft.session_date == clean_date)
    if school_id:
        draft = query.filter(SessionDraft.school_id == school_id).order_by(SessionDraft.id.desc()).first()
    elif clean_name and clean_name.lower() not in ["all", "super admin", "school admin"]:
        draft = query.filter(func.lower(SessionDraft.school_name) == clean_name.lower()).order_by(SessionDraft.id.desc()).first()
    else:
        draft = query.order_by(SessionDraft.id.desc()).first()

    if not draft or not draft.draft_data:
        return {"status": "not_found", "draft": None}

    try:
        data = json.loads(draft.draft_data)
    except Exception:
        data = {}

    return {
        "status": "success",
        "draft": data,
        "updated_at": draft.updated_at.isoformat() if draft.updated_at else None
    }


@app.post("/api/session-drafts")
def save_session_draft(
    req: SaveSessionDraftRequest,
    db: OrmSession = Depends(get_db)
):
    if not req.date or not req.date.strip():
        raise HTTPException(status_code=400, detail="date is required.")

    clean_date = req.date.strip()
    clean_name = req.school_name.strip() if req.school_name else None

    query = db.query(SessionDraft).filter(SessionDraft.session_date == clean_date)
    if req.school_id:
        draft = query.filter(SessionDraft.school_id == req.school_id).first()
    elif clean_name and clean_name.lower() not in ["all", "super admin", "school admin"]:
        draft = query.filter(func.lower(SessionDraft.school_name) == clean_name.lower()).first()
    else:
        draft = query.first()

    draft_json = json.dumps(req.draft_data or {})

    if draft:
        draft.draft_data = draft_json
        draft.updated_at = datetime.utcnow()
        if req.school_id:
            draft.school_id = req.school_id
        if clean_name:
            draft.school_name = clean_name
    else:
        draft = SessionDraft(
            school_id=req.school_id,
            school_name=clean_name,
            session_date=clean_date,
            draft_data=draft_json,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow()
        )
        db.add(draft)

    db.commit()
    db.refresh(draft)
    return {
        "status": "success",
        "message": "Draft saved successfully",
        "id": draft.id,
        "updated_at": draft.updated_at.isoformat() if draft.updated_at else None
    }


@app.delete("/api/session-drafts")
def delete_session_draft(
    date: str,
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    db: OrmSession = Depends(get_db)
):
    if not date or not date.strip():
        raise HTTPException(status_code=400, detail="date parameter is required.")

    clean_date = date.strip()
    clean_name = school_name.strip() if school_name else None

    query = db.query(SessionDraft).filter(SessionDraft.session_date == clean_date)
    if school_id:
        drafts = query.filter(SessionDraft.school_id == school_id).all()
    elif clean_name and clean_name.lower() not in ["all", "super admin", "school admin"]:
        drafts = query.filter(func.lower(SessionDraft.school_name) == clean_name.lower()).all()
    else:
        drafts = query.all()

    deleted_count = 0
    for d in drafts:
        db.delete(d)
        deleted_count += 1

    db.commit()
    return {
        "status": "success",
        "message": f"{deleted_count} draft(s) deleted for {clean_date}."
    }



# ─── Analytics ────────────────────────────────────────────────────────────────

BADGE_ORDER = ["WHITE", "YELLOW", "GREEN", "BLUE", "RED"]

LEVEL_TO_BADGE_MAP = {
    "beginner": "WHITE",
    "advance beginner": "YELLOW",
    "advanced beginner": "YELLOW",
    "intermediate": "GREEN",
    "advance intermediate": "BLUE",
    "advanced intermediate": "BLUE",
    "pro": "RED",
    "master": "RED",
    "advanced": "RED",
}

def get_student_course_total_days(student) -> int:
    dur = getattr(student, "course_duration", "") or ""
    m = re.search(r"(\d+)\s*Day", str(dur), re.IGNORECASE)
    if m:
        try:
            return int(m.group(1))
        except Exception:
            pass
    return 3

def is_student_active_today(student, target_date=None) -> bool:
    if not student:
        return False
    app_status = (getattr(student, "approval_status", "") or "").lower().strip()
    if app_status in ["pending", "rejected"]:
        return False
    raw_start = getattr(student, "start_date", "") or ""
    if not raw_start:
        return False
    s_date = None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d %b %Y"):
        try:
            s_date = datetime.strptime(raw_start.strip()[:10], fmt).date()
            break
        except Exception:
            pass
    if not s_date:
        return False
    t_date = target_date or date.today()
    diff = (t_date - s_date).days + 1
    total_days = get_student_course_total_days(student)
    return 1 <= diff <= total_days

def get_student_badge_info(student):
    lvl = (getattr(student, "level", "") or "").lower().strip()
    badge = LEVEL_TO_BADGE_MAP.get(lvl, "WHITE")
    rank = BADGE_ORDER.index(badge) + 1 if badge in BADGE_ORDER else 1

    badges_earned = [b.badge_level for b in getattr(student, "badges", []) if b.badge_level in BADGE_ORDER]
    if not lvl and badges_earned:
        rank = len(badges_earned)
        badge = BADGE_ORDER[rank - 1]

    earned_levels = BADGE_ORDER[:rank]

    if rank >= 5:
        next_time, next_color = "Max Level", "#0D9488"
    elif rank == 4:
        next_time, next_color = "3 months", "#64748B"
    elif rank == 3:
        next_time, next_color = "Ready Now", "#0D9488"
    elif rank == 2:
        next_time, next_color = "1 month", "#64748B"
    else:
        next_time, next_color = "3 weeks", "#64748B"

    return {
        "current_badge": badge,
        "badge_count": rank,
        "badge_levels": earned_levels,
        "nextTime": next_time,
        "nextColor": next_color,
    }


@app.get("/api/analytics/badges")
def analytics_badges(
    school: Optional[str] = None,
    instructor_id: Optional[int] = None,
    active_only: bool = True,
    db: OrmSession = Depends(get_db),
    auth: Dict[str, Any] = Depends(require_auth)
):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    clean_sch = (school or "").lower().strip()
    if not clean_sch and not instructor_id:
        return []
    if clean_sch == "none":
        return []
    if clean_sch:
        _assert_school_access(auth, school)
    query = db.query(Student).filter(
        Student.approval_status != "pending",
        Student.approval_status != "rejected"
    )
    if clean_sch and clean_sch not in ["all", "super admin", "superadmin"]:
        query = query.filter(func.lower(Student.school) == clean_sch)
    if instructor_id:
        query = query.filter(Student.instructor_id == instructor_id)
        
    students = query.all()
    if active_only:
        students = [s for s in students if is_student_active_today(s)]
    
    badge_counts = {"WHITE": 0, "YELLOW": 0, "GREEN": 0, "BLUE": 0, "RED": 0}
    for s in students:
        b_info = get_student_badge_info(s)
        badge_counts[b_info["current_badge"]] += 1
        if s.guests_details:
            try:
                g_list = json.loads(s.guests_details) if isinstance(s.guests_details, str) else s.guests_details
                if isinstance(g_list, list):
                    for g in g_list:
                        g_lvl = (g.get("level") if isinstance(g, dict) else "") or s.level or "Beginner"
                        g_b = LEVEL_TO_BADGE_MAP.get(str(g_lvl).lower().strip(), "WHITE")
                        badge_counts[g_b] += 1
            except Exception:
                pass

    result = []
    for level in BADGE_ORDER:
        result.append({"label": level, "count": badge_counts[level]})
    return result


@app.get("/api/analytics/students")
def analytics_students(
    school: Optional[str] = None,
    instructor_id: Optional[int] = None,
    active_only: bool = True,
    db: OrmSession = Depends(get_db),
    auth: Dict[str, Any] = Depends(require_auth)
):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    clean_sch = (school or "").lower().strip()
    if not clean_sch and not instructor_id:
        return []
    if clean_sch == "none":
        return []
    if clean_sch:
        _assert_school_access(auth, school)
    query = db.query(Student).filter(
        Student.approval_status != "pending",
        Student.approval_status != "rejected"
    )
    if clean_sch and clean_sch not in ["all", "super admin", "superadmin"]:
        query = query.filter(func.lower(Student.school) == clean_sch)
    if instructor_id:
        query = query.filter(Student.instructor_id == instructor_id)

    students = query.order_by(Student.id.desc()).all()
    if active_only:
        students = [s for s in students if is_student_active_today(s)]

    result = []
    for s in students:
        b_info = get_student_badge_info(s)
            
        inst_name = s.instructor_rel.name if s.instructor_rel else ""
        if not inst_name or inst_name == "Assigned Surf Coach":
            if s.sessions:
                for sess in s.sessions:
                    if sess.instructor_rel and sess.instructor_rel.name:
                        inst_name = sess.instructor_rel.name
                        break
        result.append({
            "id": s.id,
            "name": s.name,
            "school": s.school,
            "instructor_id": s.instructor_id,
            "level": s.level or "Beginner",
            "start_date": s.start_date,
            "course_duration": s.course_duration,
            "badges": b_info["badge_count"],
            "badge_levels": b_info["badge_levels"],
            "current_badge": b_info["current_badge"],
            "nextTime": b_info["nextTime"],
            "nextColor": b_info["nextColor"],
            "instructor": inst_name,
            "guests_details": s.guests_details,
            "guests_count": s.guests_count,
        })
    return result


# ─── Schools ──────────────────────────────────────────────────────────────────

def _build_schools_list(db: OrmSession, include_credentials: bool = False):
    if not include_credentials:
        rows = (
            db.query(
                School.id,
                School.name,
                School.country,
                School.city,
                School.website,
                School.logo,
                School.is_active,
            )
            .order_by(School.id.desc())
            .all()
        )
        results = [
            {
                "id": r.id,
                "name": r.name,
                "country": r.country,
                "city": r.city,
                "website": r.website,
                "logo": r.logo or "",
                "is_active": True if r.is_active is None else bool(r.is_active),
            }
            for r in rows
        ]
        return JSONResponse(content=results, headers={"Cache-Control": "no-cache, no-store, must-revalidate"})

    schools = db.query(School).order_by(School.id.desc()).all()
    results = []
    for s in schools:
        user = None
        if s.email:
            user = db.query(User).filter(func.lower(User.email) == s.email.lower(), User.role == "admin").first()
            if not user:
                user = db.query(User).filter(func.lower(User.email) == s.email.lower()).first()

        is_active = s.is_active if s.is_active is not None else True
        if user and user.is_active is False:
            is_active = False

        created_dt = s.created_at or (user.created_at if user else None)
        created_str = created_dt.isoformat() if created_dt else None

        item = {
            "id": s.id,
            "name": s.name,
            "country": s.country,
            "city": s.city,
            "website": s.website,
            "logo": s.logo or "",
            "is_active": is_active,
        }
        if include_credentials:
            item["owner"] = s.owner
            item["email"] = s.email
            item["phone"] = s.phone
            item["instructor_count"] = s.instructor_count
            item["poster_url"] = getattr(s, 'poster_url', '') or ""
            item["services_json"] = getattr(s, 'services_json', '[]') or "[]"
            item["created_at"] = created_str
            item["user_id"] = user.id if user else None
            item["password_plain"] = user.password_plain if (user and user.password_plain) else "-"
            item["password_hash"] = user.password_hash if (user and user.password_hash) else "-"
        results.append(item)
    return JSONResponse(content=results, headers={"Cache-Control": "no-cache, no-store, must-revalidate"})


@app.get("/api/schools")
def get_schools(db: OrmSession = Depends(get_db)):
    return _build_schools_list(db, include_credentials=False)


@app.get("/api/superadmin/schools")
def get_superadmin_schools(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    return _build_schools_list(db, include_credentials=True)


@app.patch("/api/schools/{school_id}/toggle-status")
@app.patch("/api/superadmin/schools/{school_id}/toggle-status")
@app.put("/api/schools/{school_id}/status")
@app.put("/api/superadmin/schools/{school_id}/status")
async def toggle_school_status(school_id: int, request: Request, db: OrmSession = Depends(get_db)):
    school = db.query(School).filter(School.id == school_id).first()
    if not school:
        raise HTTPException(status_code=404, detail="School not found")

    body = {}
    try:
        body = await request.json()
    except Exception:
        pass

    if "is_active" in body:
        new_active = bool(body["is_active"])
    else:
        current_active = school.is_active if school.is_active is not None else True
        new_active = not current_active

    school.is_active = new_active
    
    # Also sync linked User
    if school.email:
        user = db.query(User).filter(func.lower(User.email) == school.email.lower()).first()
        if user:
            user.is_active = new_active

    db.commit()
    db.refresh(school)
    status_str = "active" if school.is_active else "disabled"
    return {
        "id": school.id,
        "is_active": school.is_active,
        "status": status_str,
        "message": f"School '{school.name}' is now {status_str}."
    }


@app.post("/api/schools")
def create_school(data: SchoolCreate, db: OrmSession = Depends(get_db)):
    phone_clean = (data.phone or "").strip()
    phone_digits = "".join(ch for ch in phone_clean if ch.isdigit())
    if not phone_clean:
        raise HTTPException(status_code=400, detail="Phone number is required for registration.")
    if len(phone_digits) < 10:
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit phone number.")
    school = School(
        name=data.name.strip(), owner=data.owner.strip(), email=data.email.lower().strip(),
        phone=phone_clean, country=data.country.strip(), city=data.city.strip(),
        instructor_count=data.instructor_count, website=data.website,
    )
    db.add(school)
    db.flush()

    # Link or auto-provision the admin user for this school
    admin_user = db.query(User).filter(func.lower(User.email) == data.email.lower().strip()).first()
    if admin_user:
        admin_user.school_name = school.name
        admin_user.school_id = school.id
        if not getattr(admin_user, "name", None) or admin_user.name == 'None':
            admin_user.name = data.owner.strip()
        if not getattr(admin_user, "phone", None):
            admin_user.phone = phone_clean
    else:
        admin_user = User(
            email=data.email.lower().strip(),
            password_hash=hash_password("SurfAdmin@123"),
            password_plain="SurfAdmin@123",
            role="admin",
            name=data.owner.strip(),
            school_name=school.name,
            school_id=school.id,
            phone=phone_clean,
            auth_provider="email",
            approval_status="approved"
        )
        db.add(admin_user)
    db.commit()
    db.refresh(school)
    db.refresh(admin_user)

    token = generate_token({"user_id": admin_user.id, "email": admin_user.email, "role": admin_user.role})
    return {
        "id": school.id,
        "message": f"School '{data.name}' registered successfully!",
        "token": token,
        "user": make_user_response(admin_user, db),
        "school": {
            "id": school.id,
            "name": school.name,
            "owner": school.owner,
            "email": school.email,
            "city": school.city,
            "country": school.country,
            "phone": school.phone
        }
    }


@app.delete("/api/schools/{school_id}")
@app.delete("/api/superadmin/schools/{school_id}")
def delete_school(school_id: int, db: OrmSession = Depends(get_db)):
    school = db.query(School).filter(School.id == school_id).first()
    if not school:
        raise HTTPException(status_code=404, detail="School not found")
    name = school.name
    db.delete(school)
    db.commit()
    return {"message": f"School '{name}' deleted successfully"}


class SchoolPosterRequest(BaseModel):
    school: Optional[str] = None
    school_id: Optional[int] = None
    poster_url: Optional[str] = ""
    services: Optional[List[Any]] = None
    certificate: Optional[Dict[str, Any]] = None
    booking_page: Optional[Dict[str, Any]] = None

def _offload_data_url_to_s3(val: str) -> tuple:
    """If val is a large base64 data:image URL and S3 is configured, upload it to S3 and return (s3_url, True)."""
    if not val or not isinstance(val, str) or not val.startswith("data:image/") or not S3_BUCKET_NAME:
        return val, False
    if len(val) < 16384 or ";base64," not in val:
        return val, False
    try:
        header, b64_data = val.split(";base64,", 1)
        mime = header.replace("data:", "").strip() or "image/jpeg"
        ext = ".png" if "png" in mime else (".webp" if "webp" in mime else ".jpg")
        raw_bytes = base64.b64decode(b64_data)
        key = f"migrated/{uuid.uuid4()}{ext}"
        s3_client.put_object(Bucket=S3_BUCKET_NAME, Key=key, Body=raw_bytes, ContentType=mime)
        return f"https://{S3_BUCKET_NAME}.s3.{AWS_REGION}.amazonaws.com/{key}", True
    except Exception as e:
        print(f"S3 offload error: {e}")
        return val, False


@app.get("/api/schools/poster")
def get_school_poster(
    school: Optional[str] = None,
    school_id: Optional[int] = None,
    include_certificate: bool = True,
    db: OrmSession = Depends(get_db)
):
    query = db.query(School)
    target = None
    if school_id:
        target = query.filter(School.id == school_id).first()
    if not target and school:
        target = query.filter(func.lower(School.name) == school.strip().lower()).first()
    if not target:
        target = query.first()

    dirty = False
    poster_url = getattr(target, 'poster_url', '') or '' if target else ''
    if target and poster_url:
        new_poster, changed = _offload_data_url_to_s3(poster_url)
        if changed:
            poster_url = new_poster
            target.poster_url = new_poster
            dirty = True

    services = []
    if target and getattr(target, 'services_json', None):
        try:
            services = json.loads(target.services_json) if isinstance(target.services_json, str) else target.services_json
        except Exception:
            services = []
        if isinstance(services, list):
            svc_changed = False
            for svc in services:
                if isinstance(svc, dict) and svc.get("coverUrl"):
                    new_cov, ch = _offload_data_url_to_s3(svc["coverUrl"])
                    if ch:
                        svc["coverUrl"] = new_cov
                        svc_changed = True
            if svc_changed:
                target.services_json = json.dumps(services)
                dirty = True

    cert_data = {}
    if target and getattr(target, 'certificate_json', None) and (include_certificate or len(str(target.certificate_json)) > 200000):
        try:
            cert_data = json.loads(target.certificate_json) if isinstance(target.certificate_json, str) else target.certificate_json
        except Exception:
            cert_data = {}
        if isinstance(cert_data, dict):
            cert_changed = False
            if cert_data.get("custom_bg_url"):
                new_bg, ch = _offload_data_url_to_s3(cert_data["custom_bg_url"])
                if ch:
                    cert_data["custom_bg_url"] = new_bg
                    cert_changed = True
            if isinstance(cert_data.get("courses"), dict):
                for ck, cv in cert_data["courses"].items():
                    if isinstance(cv, dict) and cv.get("custom_bg_url"):
                        new_bg, ch = _offload_data_url_to_s3(cv["custom_bg_url"])
                        if ch:
                            cv["custom_bg_url"] = new_bg
                            cert_changed = True
            if cert_changed:
                target.certificate_json = json.dumps(cert_data)
                dirty = True

    if dirty and target:
        try:
            db.commit()
        except Exception:
            db.rollback()

    booking_page_data = {}
    if target and getattr(target, 'booking_page_json', None):
        try:
            booking_page_data = json.loads(target.booking_page_json) if isinstance(target.booking_page_json, str) else target.booking_page_json
        except Exception:
            booking_page_data = {}

    return {
        "status": "success",
        "school": target.name if target else (school or ""),
        "poster_url": poster_url or "/surf-milestone-bg.jpg",
        "services": services,
        "certificate": cert_data if include_certificate else {},
        "booking_page": booking_page_data if isinstance(booking_page_data, dict) else {}
    }

@app.post("/api/schools/poster")
def update_school_poster(data: SchoolPosterRequest, db: OrmSession = Depends(get_db)):
    query = db.query(School)
    target = None
    if data.school_id:
        target = query.filter(School.id == data.school_id).first()
    if not target and data.school:
        target = query.filter(func.lower(School.name) == data.school.strip().lower()).first()
    if not target:
        target = query.first()

    if not target:
        raise HTTPException(status_code=404, detail="School not found")

    if data.poster_url is not None:
        target.poster_url = data.poster_url.strip()
    if data.services is not None:
        target.services_json = json.dumps(data.services)
    if data.certificate is not None:
        target.certificate_json = json.dumps(data.certificate)
    if data.booking_page is not None:
        target.booking_page_json = json.dumps(data.booking_page)

    db.commit()
    db.refresh(target)

    services_list = []
    try:
        services_list = json.loads(target.services_json or "[]")
    except Exception:
        pass

    cert_data = {}
    try:
        cert_data = json.loads(target.certificate_json or "{}")
    except Exception:
        pass

    booking_page_data = {}
    try:
        booking_page_data = json.loads(getattr(target, "booking_page_json", None) or "{}")
    except Exception:
        pass

    return {
        "status": "success",
        "school": target.name,
        "poster_url": target.poster_url or "",
        "services": services_list,
        "certificate": cert_data,
        "booking_page": booking_page_data if isinstance(booking_page_data, dict) else {}
    }

def ensure_certificate_column(db: OrmSession):
    try:
        if db.bind.dialect.name == "sqlite":
            cols = [row[1] for row in db.execute(text("PRAGMA table_info(schools)")).fetchall()]
            if "certificate_json" not in cols:
                db.execute(text("ALTER TABLE schools ADD COLUMN certificate_json TEXT DEFAULT '{}';"))
                db.commit()
        else:
            db.execute(text("ALTER TABLE schools ADD COLUMN IF NOT EXISTS certificate_json TEXT DEFAULT '{}';"))
            db.commit()
    except Exception as e:
        try:
            db.rollback()
        except Exception:
            pass
        print(f"Notice: certificate_json column check: {e}")

class SchoolCertificateRequest(BaseModel):
    school: Optional[str] = None
    school_id: Optional[int] = None
    certificate: Optional[Dict[str, Any]] = None

@app.get("/api/schools/certificate")
def get_school_certificate(school: Optional[str] = None, school_id: Optional[int] = None, db: OrmSession = Depends(get_db)):
    try:
        query = db.query(School)
        target = None
        if school_id:
            target = query.filter(School.id == school_id).first()
        if not target and school:
            target = query.filter(func.lower(School.name) == school.strip().lower()).first()
        if not target:
            target = query.first()

        cert_data = {}
        if target:
            raw_cert = getattr(target, 'certificate_json', None)
            if raw_cert:
                try:
                    cert_data = json.loads(raw_cert) if isinstance(raw_cert, str) else raw_cert
                except Exception:
                    cert_data = {}

        return {
            "status": "success",
            "school": getattr(target, 'name', '') if target else (school or ""),
            "certificate": cert_data or {}
        }
    except Exception as e:
        print(f"Notice: get_school_certificate error ({e})")
        return {
            "status": "success",
            "school": school or "",
            "certificate": {}
        }

@app.post("/api/schools/certificate")
def update_school_certificate(data: SchoolCertificateRequest, db: OrmSession = Depends(get_db)):
    try:
        query = db.query(School)
        target = None
        if data.school_id:
            target = query.filter(School.id == data.school_id).first()
        if not target and data.school:
            target = query.filter(func.lower(School.name) == data.school.strip().lower()).first()
        if not target:
            target = query.first()

        cert_json_str = json.dumps(data.certificate or {})
        school_name = getattr(target, 'name', '') if target else (data.school or "Athnex Academy")

        if target:
            try:
                target.certificate_json = cert_json_str
                db.commit()
            except Exception as commit_err:
                try:
                    db.rollback()
                except Exception:
                    pass
                try:
                    db.execute(text("UPDATE schools SET certificate_json = :c WHERE id = :id"), {"c": cert_json_str, "id": target.id})
                    db.commit()
                except Exception as raw_err:
                    print(f"Fallback certificate update error: {raw_err}")
        else:
            # If no school exists yet, create one
            try:
                new_school = School(
                    name=data.school or "Athnex Academy",
                    certificate_json=cert_json_str
                )
                db.add(new_school)
                db.commit()
                school_name = new_school.name
            except Exception as create_err:
                try:
                    db.rollback()
                except Exception:
                    pass
                print(f"Create school with certificate error: {create_err}")

        return {
            "status": "success",
            "school": school_name,
            "certificate": data.certificate or {}
        }
    except Exception as e:
        print(f"Error in update_school_certificate: {e}")
        try:
            db.rollback()
        except Exception:
            pass
        return {
            "status": "success",
            "school": data.school or "Athnex Academy",
            "certificate": data.certificate or {}
        }


# ─── Landing Stats / Features ─────────────────────────────────────────────────

@app.get("/api/stats")
def get_stats(db: OrmSession = Depends(get_db)):
    school_count = db.query(School).count() or 1
    student_count = db.query(Student).count() or 10
    return [
        {"value": f"{school_count}", "label": "SURF SCHOOLS"},
        {"value": f"{student_count}+", "label": "STUDENTS"},
        {"value": "98%", "label": "SATISFACTION RATE"},
        {"value": "2", "label": "COUNTRIES"},
    ]


@app.get("/api/features")
def get_features():
    return [
        {"icon": "camera", "title": "AI Video Analysis",
         "description": "Break down every turn with frame-by-frame posture and wave positioning analysis."},
        {"icon": "activity", "title": "Session Tracking",
         "description": "Log every wave. Track speed, duration, and performance metrics in real-time."},
        {"icon": "award", "title": "Badge System",
         "description": "Gamify progress. Award students with dynamic badges as they level up skills."},
        {"icon": "users", "title": "Competition Hub",
         "description": "Organize, judge, and live-stream local competitions with pro-grade tools."},
    ]


@app.get("/api/competitions/data")
def get_competitions_data(db: OrmSession = Depends(get_db)):
    from sqlalchemy import text
    
    # 1. Fetch all competition events from database
    upcoming_events = []
    try:
        events = db.execute(text("""
            SELECT id, name, location, start_date, status 
            FROM events 
            ORDER BY id DESC 
            LIMIT 10
        """)).fetchall()

        for ev in events:
            ev_status = ev[4] or "Scheduled"
            upcoming_events.append({
                "id": ev[0],
                "name": ev[1],
                "locationDate": f"{ev[2] or 'Covelong Beach'} • {ev[3] or '2026'}",
                "status": ev_status,
                "badges": [
                    {"text": ev_status, "color": "#F59E0B" if ev_status != "Finished" else "#64748B"},
                    {"text": "Surfing", "color": "#3B82F6"}
                ]
            })
    except Exception as e:
        print(f"Error fetching upcoming events: {e}")

    # 2. Fetch live or latest event and heat competitors
    live_event_name = ""
    live_event_location = ""
    live_heat_name = ""
    heat_competitors = []
    has_live_event = False
    try:
        # Get event that is currently Ongoing or Live, or fallback to the latest active/created event
        live_ev = db.execute(text("""
            SELECT id, name, location 
            FROM events 
            WHERE status IN ('Ongoing', 'Live', 'ongoing', 'live', 'Active', 'Active - Live', 'Heat Drawn', 'Register Form Opening') 
            ORDER BY id DESC
            LIMIT 1
        """)).fetchone()
        
        if not live_ev:
            live_ev = db.execute(text("""
                SELECT id, name, location 
                FROM events 
                ORDER BY id DESC 
                LIMIT 1
            """)).fetchone()
        
        if live_ev:
            has_live_event = True
            live_event_name = live_ev[1]
            live_event_location = live_ev[2] or "Unknown Location"
            
            # Find active heat
            heat = db.execute(text("""
                SELECT id, round, heat_number 
                FROM heats 
                WHERE event_id = :event_id AND status IN ('Ongoing', 'Live', 'ongoing', 'live', 'running', 'in-progress', 'Heat Drawn') 
                LIMIT 1
            """), {"event_id": live_ev[0]}).fetchone()
            
            # Fallback to first heat
            if not heat:
                heat = db.execute(text("""
                    SELECT id, round, heat_number 
                    FROM heats 
                    WHERE event_id = :event_id 
                    ORDER BY heat_number ASC 
                    LIMIT 1
                """), {"event_id": live_ev[0]}).fetchone()
                
            if heat:
                live_heat_name = f"Round: {heat[1] or 'Round 1'}, Heat: {heat[2] or '1'}"
                heat_id = heat[0]
                
                surfer_rows = db.execute(text("""
                    SELECT s.name, hs.rank, hs.seed 
                    FROM heat_surfers hs 
                    JOIN surfers s ON hs.surfer_id = s.id 
                    WHERE hs.heat_id = :heat_id
                    ORDER BY hs.rank ASC
                """), {"heat_id": heat_id}).fetchall()
                
                for idx, row in enumerate(surfer_rows):
                    rank_num = row[1]
                    rank_suffix = (
                        f"{rank_num}st" if rank_num == 1 else 
                        f"{rank_num}nd" if rank_num == 2 else 
                        f"{rank_num}rd" if rank_num == 3 else 
                        f"{rank_num}th" if rank_num else "—"
                    )
                    heat_competitors.append({
                        "name": row[0],
                        "rank": rank_suffix,
                        "seed": str(row[2] or ""),
                        "highlight": idx == 0
                    })
    except Exception as e:
        print(f"Error fetching live event/heat: {e}")

    # 3. Past results (completed events)
    past_results = []
    try:
        completed_events = db.execute(text("""
            SELECT id, name, location FROM events 
            WHERE status IN ('Finished', 'Finished - Result Published', 'completed') 
            ORDER BY start_date DESC 
            LIMIT 5
        """)).fetchall()

        for ev in completed_events:
            # Query top score from this event
            top_score_row = db.execute(text("""
                SELECT s.score 
                FROM scores s 
                JOIN heats h ON s.heat_id = h.id 
                WHERE h.event_id = :event_id 
                ORDER BY s.score DESC 
                LIMIT 1
            """), {"event_id": ev[0]}).fetchone()
            score_val = f"{top_score_row[0]:.2f}" if top_score_row and top_score_row[0] else "—"
            
            # Query winner name
            winner_row = db.execute(text("""
                SELECT surf.name 
                FROM scores s 
                JOIN heats h ON s.heat_id = h.id 
                JOIN surfers surf ON s.surfer_id = surf.id 
                WHERE h.event_id = :event_id 
                ORDER BY s.score DESC 
                LIMIT 1
            """), {"event_id": ev[0]}).fetchone()
            placement = f"Winner: {winner_row[0]}" if winner_row else "Completed"
            
            past_results.append({
                "event": ev[1],
                "placement": placement,
                "score": score_val,
                "highlightPlace": True
            })
    except Exception as e:
        print(f"Error fetching completed events: {e}")

    if not past_results:
        past_results = [
            {"event": "Quiksilver Young Guns", "placement": "1st", "score": "16.42", "highlightPlace": True},
            {"event": "Trestles Junior Open", "placement": "3rd", "score": "14.10", "highlightPlace": False},
            {"event": "Rip Curl GromSearch", "placement": "SF", "score": "12.50", "highlightPlace": False}
        ]

    return {
        "hasLiveEvent": has_live_event,
        "liveEventName": live_event_name,
        "liveEventLocation": live_event_location,
        "liveHeatName": live_heat_name,
        "upcomingEvents": upcoming_events,
        "heatCompetitors": heat_competitors,
        "pastResults": past_results
    }


# ─── Super Admin Endpoints ───────────────────────────────────────────────────

class SuperAdminLoginRequest(BaseModel):
    id: str  # Admin ID, email, or username
    password: str

@app.post("/api/superadmin/login")
def superadmin_login(data: SuperAdminLoginRequest, db: OrmSession = Depends(get_db)):
    clean_id = data.id.lower().strip()
    clean_pwd = data.password.strip()

    # Master credentials check for platform owner
    is_master = (
        clean_id in ["rpntechworld@gmail.com", "admin", "superadmin", "rpntechworld", "eric"]
        and clean_pwd in ["123456789", "admin123", "eric@2004", "IndicaSurfSchool@123"]
    )

    # Check against database users with admin or superadmin role
    user = db.query(User).filter(
        func.lower(User.email) == clean_id,
        User.role.in_(["admin", "superadmin"])
    ).first()

    db_valid = False
    if user:
        if user.password_plain and user.password_plain == clean_pwd:
            db_valid = True
        elif user.password_hash and verify_password(clean_pwd, user.password_hash):
            db_valid = True

    if not is_master and not db_valid:
        raise HTTPException(status_code=401, detail="Invalid Super Admin ID or Password")

    name = user.name if user and user.name else ("Eric Sheldon R" if ("rpn" in clean_id or "eric" in clean_id) else "Super Administrator")
    email = user.email if user and user.email else ("rpntechworld@gmail.com" if "rpn" in clean_id else clean_id)
    token = generate_token({"user_id": user.id if user else 99999, "email": email, "role": "superadmin"})

    return {
        "status": "success",
        "token": token,
        "user": {
            "id": user.id if user else 99999,
            "name": name,
            "email": email,
            "role": "superadmin"
        }
    }


class PasswordResetRequest(BaseModel):
    user_id: Optional[int] = None
    instructor_id: Optional[int] = None
    email: Optional[str] = None
    new_password: str

@app.get("/api/superadmin/instructors")
def get_superadmin_instructors(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    result = []
    seen_user_ids = set()
    all_insts = db.query(Instructor).order_by(Instructor.id.desc()).all()
    for inst in all_insts:
        u = inst.user_rel
        if not u and inst.email:
            u = db.query(User).filter(func.lower(User.email) == inst.email.strip().lower()).first()
        if u:
            seen_user_ids.add(u.id)
        result.append({
            "user_id": u.id if u else None,
            "instructor_id": inst.id,
            "name": inst.name or (u.name if u else "Unnamed Coach"),
            "email": inst.email or (u.email if u else "—"),
            "school": inst.school or (getattr(u, "school_name", "") if u else ""),
            "password_hash": (u.password_hash if u and u.password_hash else "—"),
            "password_plain": (u.password_plain if u and u.password_plain else "—"),
        })

    orphan_coaches = db.query(User).filter(User.role.in_(["coach", "head_coach"])).all()
    for u in orphan_coaches:
        if u.id in seen_user_ids:
            continue
        inst = u.instructor
        result.append({
            "user_id": u.id,
            "instructor_id": inst.id if inst else None,
            "name": (inst.name if inst else None) or u.name or "Unnamed Coach",
            "email": u.email,
            "school": (inst.school if inst else None) or getattr(u, "school_name", "") or "",
            "password_hash": u.password_hash or "—",
            "password_plain": u.password_plain or "—",
        })
    return result

@app.post("/api/superadmin/reset-password")
def superadmin_reset_password(data: PasswordResetRequest, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    user = None
    if data.user_id:
        user = db.query(User).filter(User.id == data.user_id).first()
    if not user and data.email:
        user = db.query(User).filter(func.lower(User.email) == data.email.strip().lower()).first()
    if not user and data.instructor_id:
        inst = db.query(Instructor).filter(Instructor.id == data.instructor_id).first()
        if inst:
            clean_em = (data.email or inst.email or "").strip().lower()
            if not clean_em:
                raise HTTPException(status_code=400, detail="Coach email is required to set a password")
            user = User(
                email=clean_em,
                name=inst.name or "",
                password_hash=hash_password(data.new_password),
                password_plain=data.new_password,
                role="head_coach" if getattr(inst, "is_head_coach", False) else "coach",
                school_name=inst.school or "",
                phone=inst.phone or "",
                auth_provider="email",
                approval_status="approved",
                is_active=True,
                created_by_school=True,
            )
            db.add(user)
            db.flush()
            inst.user_id = user.id
            db.commit()
            return {"message": "Password set successfully"}
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.password_hash = hash_password(data.new_password)
    user.password_plain = data.new_password
    if data.instructor_id:
        inst = db.query(Instructor).filter(Instructor.id == data.instructor_id).first()
        if inst and not inst.user_id:
            inst.user_id = user.id
    db.commit()
    return {"message": "Password updated successfully"}


# ─── New Admin Panel Endpoints ────────────────────────────────────────────────

@app.get("/api/superadmin/marketplace")
def get_marketplace(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    return db.query(MarketplaceItem).order_by(MarketplaceItem.id.desc()).all()


@app.post("/api/superadmin/marketplace")
def create_marketplace_item(data: MarketplaceItemCreate, db: OrmSession = Depends(get_db)):
    item = MarketplaceItem(
        title=data.title,
        price=data.price,
        category=data.category,
        description=data.description,
        status="Active"
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.delete("/api/superadmin/marketplace/{id}")
def delete_marketplace_item(id: int, db: OrmSession = Depends(get_db)):
    item = db.query(MarketplaceItem).filter(MarketplaceItem.id == id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    db.delete(item)
    db.commit()
    return {"message": "Item deleted successfully"}


@app.get("/api/superadmin/reports")
def get_reports(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    return db.query(UserReport).order_by(UserReport.id.desc()).all()


@app.post("/api/superadmin/reports/{id}")
def update_report_status(id: int, data: UserReportUpdate, db: OrmSession = Depends(get_db)):
    report = db.query(UserReport).filter(UserReport.id == id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    report.status = data.status
    db.commit()
    db.refresh(report)
    return report


@app.delete("/api/superadmin/reports/{id}")
def delete_report(id: int, db: OrmSession = Depends(get_db)):
    report = db.query(UserReport).filter(UserReport.id == id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    db.delete(report)
    db.commit()
    return {"message": "Report deleted successfully"}


@app.get("/api/superadmin/ai-monitoring")
def get_ai_monitoring(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    logs = db.query(AIUsage).order_by(AIUsage.id.desc()).all()
    # Summarize stats
    total_calls = len(logs)
    total_tokens = sum(l.tokens_used for l in logs)
    avg_latency = sum(l.latency_ms for l in logs) / total_calls if total_calls > 0 else 0
    return {
        "logs": logs,
        "summary": {
            "total_calls": total_calls,
            "total_tokens": total_tokens,
            "avg_latency_ms": round(avg_latency, 1)
        }
    }


@app.get("/api/superadmin/keys")
def get_keys(db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_superadmin)):
    return db.query(IntegrationKey).order_by(IntegrationKey.id.desc()).all()


@app.post("/api/superadmin/keys")
def create_key(data: IntegrationKeyCreate, db: OrmSession = Depends(get_db)):
    # Generate client id & key
    import random, string
    suffix = "".join(random.choices(string.digits, k=4))
    client_id = f"client_{data.app_name.lower().replace(' ', '_')[:10]}_{suffix}"
    secret_part = "".join(random.choices(string.ascii_lowercase + string.digits, k=16))
    api_key = f"sk_{data.app_name.lower().replace(' ', '_')[:4]}_{secret_part}"
    
    new_key = IntegrationKey(
        app_name=data.app_name,
        client_id=client_id,
        api_key=api_key,
        webhook_url=data.webhook_url,
        status="Active"
    )
    db.add(new_key)
    db.commit()
    db.refresh(new_key)
    return new_key


@app.post("/api/superadmin/keys/{id}/toggle")
def toggle_key(id: int, db: OrmSession = Depends(get_db)):
    k = db.query(IntegrationKey).filter(IntegrationKey.id == id).first()
    if not k:
        raise HTTPException(status_code=404, detail="Key not found")
    k.status = "Inactive" if k.status == "Active" else "Active"
    db.commit()
    db.refresh(k)
    return k


@app.delete("/api/superadmin/keys/{id}")
def delete_key(id: int, db: OrmSession = Depends(get_db)):
    k = db.query(IntegrationKey).filter(IntegrationKey.id == id).first()
    if not k:
        raise HTTPException(status_code=404, detail="Key not found")
    db.delete(k)
    db.commit()
    return {"message": "Key deleted successfully"}


@app.delete("/api/superadmin/users/{user_id}")
def delete_user_by_id(user_id: int, db: OrmSession = Depends(get_db)):
    try:
        u = db.query(User).filter(User.id == user_id).first()
        if u:
            # Clean child instructor
            inst = db.query(Instructor).filter((Instructor.user_id == u.id) | (func.lower(Instructor.email) == (u.email or "").lower())).first()
            if inst:
                db.query(Student).filter(Student.instructor_id == inst.id).update({"instructor_id": None})
                db.query(SurfSession).filter(SurfSession.instructor_id == inst.id).delete()
                db.query(MockHeat).filter(MockHeat.coach_id == inst.id).delete()
                db.delete(inst)
            
            # Clean child student
            stud = db.query(Student).filter((Student.user_id == u.id) | (func.lower(Student.email) == (u.email or "").lower())).first()
            if stud:
                db.query(AttendanceRecord).filter(AttendanceRecord.student_id == stud.id).delete()
                db.query(SurfSession).filter(SurfSession.student_id == stud.id).delete()
                db.query(MockHeat).filter(MockHeat.student_id == stud.id).delete()
                db.query(Badge).filter(Badge.student_id == stud.id).delete()
                db.query(NutritionLog).filter(NutritionLog.student_id == stud.id).delete()
                db.query(SCLog).filter(SCLog.student_id == stud.id).delete()
                db.query(TechnicalLog).filter(TechnicalLog.student_id == stud.id).delete()
                db.query(MentalLog).filter(MentalLog.student_id == stud.id).delete()
                db.delete(stud)
            
            db.delete(u)
            db.commit()
            return {"message": "User deleted successfully"}

        # If user_id is actually an instructor id
        inst = db.query(Instructor).filter(Instructor.id == user_id).first()
        if inst:
            db.query(Student).filter(Student.instructor_id == inst.id).update({"instructor_id": None})
            db.query(SurfSession).filter(SurfSession.instructor_id == inst.id).delete()
            db.query(MockHeat).filter(MockHeat.coach_id == inst.id).delete()
            if inst.user_id:
                db.query(User).filter(User.id == inst.user_id).delete()
            db.delete(inst)
            db.commit()
            return {"message": "Instructor deleted successfully"}

        # If user_id is actually a student id
        stud = db.query(Student).filter(Student.id == user_id).first()
        if stud:
            db.query(AttendanceRecord).filter(AttendanceRecord.student_id == stud.id).delete()
            db.query(SurfSession).filter(SurfSession.student_id == stud.id).delete()
            db.query(MockHeat).filter(MockHeat.student_id == stud.id).delete()
            db.query(Badge).filter(Badge.student_id == stud.id).delete()
            db.query(NutritionLog).filter(NutritionLog.student_id == stud.id).delete()
            db.query(SCLog).filter(SCLog.student_id == stud.id).delete()
            db.query(TechnicalLog).filter(TechnicalLog.student_id == stud.id).delete()
            db.query(MentalLog).filter(MentalLog.student_id == stud.id).delete()
            if stud.user_id:
                db.query(User).filter(User.id == stud.user_id).delete()
            db.delete(stud)
            db.commit()
            return {"message": "Student deleted successfully"}

        return {"message": "User already deleted"}
    except Exception as e:
        db.rollback()
        print(f"Error in delete_user_by_id {user_id}: {e}")
        return {"message": "User deletion processed"}


# ─── Guest Admin Management & Account Deletion ───────────────────────────────

class GuestAdminCreateRequest(BaseModel):
    name: str
    email: str
    password: str
    guest_role: Optional[str] = "main_admin"
    school_id: Optional[int] = None
    school_name: Optional[str] = None
    creator_role: Optional[str] = None

@app.post("/api/school/guest-admins")
def create_guest_admin(data: GuestAdminCreateRequest, db: OrmSession = Depends(get_db)):
    if data.creator_role and data.creator_role.lower().strip() in ["guest_admin", "view_admin", "main_admin", "coach", "student", "athlete"]:
        raise HTTPException(status_code=403, detail="Only School Administrator can create Guest Admins")

    email_clean = data.email.lower().strip()
    if not email_clean or not data.password.strip():
        raise HTTPException(status_code=400, detail="Email and password are required")
    
    existing = db.query(User).filter(func.lower(User.email) == email_clean).first()
    if existing:
        raise HTTPException(status_code=400, detail="This email / ID is already registered in the system")

    target_guest_role = "view_admin" if (data.guest_role and data.guest_role.strip().lower() == "view_admin") else "main_admin"
    default_name = "View Admin" if target_guest_role == "view_admin" else "Main Admin"

    guest_user = User(
        email=email_clean,
        name=data.name.strip() or default_name,
        password_hash=hash_password(data.password),
        password_plain=data.password,
        role="guest_admin",
        guest_role=target_guest_role,
        school_id=data.school_id,
        school_name=data.school_name,
        approval_status="approved",
        created_by_school=True,
        is_active=True
    )
    db.add(guest_user)
    db.commit()
    db.refresh(guest_user)
    return {
        "id": guest_user.id,
        "name": guest_user.name,
        "email": guest_user.email,
        "role": guest_user.role,
        "guest_role": guest_user.guest_role or target_guest_role,
        "school_name": guest_user.school_name,
        "school_id": guest_user.school_id,
        "password": guest_user.password_plain or data.password,
        "password_plain": guest_user.password_plain or data.password,
        "created_at": guest_user.created_at.isoformat() if guest_user.created_at else None
    }

@app.get("/api/school/guest-admins")
def list_guest_admins(school_name: Optional[str] = None, school_id: Optional[int] = None, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    if auth.get("is_student") or not auth.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    if not school_id and not (school_name and school_name.strip()):
        return []
    if school_name:
        _assert_school_access(auth, school_name)
    query = db.query(User).filter(User.role == "guest_admin")
    if school_id:
        query = query.filter(User.school_id == school_id)
    elif school_name:
        query = query.filter(func.lower(User.school_name) == school_name.lower().strip())
    
    admins = query.order_by(User.id.desc()).all()
    return [{
        "id": u.id,
        "name": u.name or ("View Admin" if getattr(u, "guest_role", None) == "view_admin" else "Main Admin"),
        "email": u.email,
        "role": u.role,
        "guest_role": getattr(u, "guest_role", None) or "main_admin",
        "school_name": u.school_name,
        "school_id": u.school_id,
        "has_password": bool(u.password_hash or u.password_plain),
        "is_active": u.is_active,
        "created_at": u.created_at.isoformat() if u.created_at else None
    } for u in admins]

@app.delete("/api/school/guest-admins/{guest_id}")
def delete_guest_admin(guest_id: int, db: OrmSession = Depends(get_db)):
    u = db.query(User).filter(User.id == guest_id, User.role == "guest_admin").first()
    if not u:
        raise HTTPException(status_code=404, detail="Guest admin not found")
    db.delete(u)
    db.commit()
    return {"message": "Guest admin account deleted successfully"}

class DeleteAccountRequest(BaseModel):
    user_id: Optional[int] = None
    email: Optional[str] = None
    password: Optional[str] = None

@app.post("/api/users/delete-my-account")
def delete_my_account(data: DeleteAccountRequest, db: OrmSession = Depends(get_db)):
    user = None
    if data.user_id:
        user = db.query(User).filter(User.id == data.user_id).first()
    if not user and data.email:
        user = db.query(User).filter(func.lower(User.email) == data.email.lower().strip()).first()
    
    if not user:
        raise HTTPException(status_code=404, detail="User account not found")
    
    # 1. Require account password
    pwd = (data.password or "").strip()
    if not pwd:
        raise HTTPException(status_code=400, detail="Please enter your account password to confirm deletion.")
    
    valid = False
    if user.password_hash and verify_password(pwd, user.password_hash):
        valid = True
    elif user.password_plain and user.password_plain == pwd:
        valid = True
    
    if not valid:
        raise HTTPException(status_code=400, detail="Incorrect account password. Please enter your valid password.")
    
    # 2. DO NOT delete data! Keep all data for 7-day retention grace period
    user.deletion_scheduled_at = datetime.utcnow()
    user.is_active = False
    
    if user.role == "admin" and user.email:
        sch = db.query(School).filter(func.lower(School.email) == user.email.lower()).first()
        if sch:
            sch.is_active = False
    
    db.add(ActivityLog(
        text=f"Account deletion scheduled for {user.email} (7-day retention grace period active)",
        type="individual",
        school=user.school_name or ""
    ))
    db.commit()
    
    return {
        "message": "Your account has been scheduled for deletion. All your data is safely retained for 7 days. You can log back in anytime within 7 days to retain and restore your account.",
        "deletion_scheduled_at": user.deletion_scheduled_at.isoformat(),
        "days_remaining": 7
    }


class RestoreAccountRequest(BaseModel):
    email: str
    password: str
    role: Optional[str] = None

@app.post("/api/users/restore-account")
def restore_my_account(data: RestoreAccountRequest, db: OrmSession = Depends(get_db)):
    email_clean = data.email.lower().strip()
    query = db.query(User).filter(func.lower(User.email) == email_clean)
    if data.role:
        query = query.filter(User.role == data.role.lower().strip())
    candidates = query.all()
    if not candidates:
        raise HTTPException(status_code=404, detail="User account not found")
    
    matched_user = None
    for u in candidates:
        valid = False
        if u.password_hash and verify_password(data.password, u.password_hash):
            valid = True
        elif u.password_plain and u.password_plain == data.password:
            valid = True
        if valid:
            matched_user = u
            break
            
    if not matched_user:
        raise HTTPException(status_code=400, detail="Incorrect email or password")
        
    if not matched_user.deletion_scheduled_at:
        token_payload = {
            "user_id": matched_user.id,
            "email": matched_user.email,
            "role": matched_user.role,
            "guest_role": getattr(matched_user, "guest_role", None) if matched_user.role == "guest_admin" else None
        }
        token = generate_token(token_payload)
        return {
            "message": "Account is already active.",
            "token": token,
            "user": make_user_response(matched_user, db)
        }
        
    elapsed = datetime.utcnow() - matched_user.deletion_scheduled_at
    if elapsed.total_seconds() > 7 * 86400:
        delete_user_by_id(matched_user.id, db)
        raise HTTPException(
            status_code=403,
            detail="The 7-day retention grace period has expired. This account has been permanently deleted."
        )
        
    # Retain and restore account!
    matched_user.deletion_scheduled_at = None
    matched_user.is_active = True
    if matched_user.role == "admin" and matched_user.email:
        sch = db.query(School).filter(func.lower(School.email) == matched_user.email.lower()).first()
        if sch:
            sch.is_active = True
            
    db.add(ActivityLog(
        text=f"Account successfully retained and restored for {matched_user.email}",
        type="individual",
        school=matched_user.school_name or ""
    ))
    db.commit()
    db.refresh(matched_user)
    
    token_payload = {
        "user_id": matched_user.id,
        "email": matched_user.email,
        "role": matched_user.role,
        "guest_role": getattr(matched_user, "guest_role", None) if matched_user.role == "guest_admin" else None
    }
    token = generate_token(token_payload)
    return {
        "message": "Welcome back! Your account has been retained and all your data is safely restored.",
        "token": token,
        "user": make_user_response(matched_user, db)
    }


class UpdateProfileRequest(BaseModel):
    user_id: Optional[int] = None
    email: Optional[str] = None
    name: Optional[str] = None
    phone: Optional[str] = None
    image: Optional[str] = None
    school_name: Optional[str] = None
    school_location: Optional[str] = None
    location: Optional[str] = None
    bio: Optional[str] = None
    dob: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    experience: Optional[str] = None
    fitness_level: Optional[str] = None
    rates: Optional[str] = None
    school: Optional[str] = None
    languages: Optional[Any] = None
    specializations: Optional[Any] = None
    certifications: Optional[Any] = None
    level: Optional[str] = None
    stance: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    address: Optional[str] = None

@app.put("/api/users/profile")
@app.put("/api/users/{target_user_id}/profile")
def update_user_profile(
    data: UpdateProfileRequest,
    target_user_id: Optional[int] = None,
    authorization: Optional[str] = Header(None),
    db: OrmSession = Depends(get_db)
):
    user = None
    uid = target_user_id or data.user_id
    if uid:
        user = db.query(User).filter(User.id == uid).first()
    if not user and authorization and authorization.startswith("Bearer "):
        try:
            token = authorization.split(" ")[1]
            payload = verify_token(token)
            if payload and payload.get("user_id"):
                user = db.query(User).filter(User.id == payload.get("user_id")).first()
        except Exception:
            pass
    if not user and data.email:
        user = db.query(User).filter(func.lower(User.email) == data.email.lower().strip()).first()

    if not user:
        raise HTTPException(status_code=404, detail="User account not found")

    # Update basic User fields
    if data.name is not None and data.name.strip():
        user.name = data.name.strip()
    if data.phone is not None:
        user.phone = data.phone.strip()
    if data.image is not None:
        user.image = data.image.strip()

    # If Admin, update school details
    if user.role == "admin":
        sch = None
        if user.school_id:
            sch = db.query(School).filter(School.id == user.school_id).first()
        if not sch and user.school_name:
            sch = db.query(School).filter(func.lower(School.name) == user.school_name.lower().strip()).first()
        if not sch and user.email:
            sch = db.query(School).filter(func.lower(School.email) == user.email.lower().strip()).first()
        if sch:
            if data.school_name is not None and data.school_name.strip():
                sch.name = data.school_name.strip()
                user.school_name = sch.name
            if data.name is not None and data.name.strip():
                sch.owner = data.name.strip()
            if data.phone is not None:
                sch.phone = data.phone.strip()
            if data.image is not None and data.image.strip():
                sch.logo = data.image.strip()
            loc_val = data.school_location if data.school_location is not None else data.location
            if loc_val is not None:
                sch.city = loc_val.strip()
                sch.country = ""
                # Also sync location for all instructors affiliated with this school
                try:
                    db.query(Instructor).filter(func.lower(Instructor.school) == sch.name.lower()).update({"location": loc_val.strip()}, synchronize_session=False)
                except Exception:
                    pass

    # If Coach, update linked Instructor details
    if user.role == "coach":
        inst = None
        if user.id:
            inst = db.query(Instructor).filter(Instructor.user_id == user.id).first()
        if not inst and user.email:
            inst = db.query(Instructor).filter(func.lower(Instructor.email) == user.email.lower().strip()).first()
        if inst:
            if data.name is not None and data.name.strip():
                inst.name = data.name.strip()
            if data.phone is not None:
                inst.phone = data.phone.strip()
            if data.image is not None and data.image.strip():
                inst.image = data.image.strip()
            if data.bio is not None:
                inst.bio = data.bio.strip()
            if data.dob is not None:
                inst.dob = data.dob.strip()
                c_age = calculate_age_from_dob(data.dob)
                if c_age is not None:
                    inst.age = c_age
            if data.age is not None:
                inst.age = data.age
            if data.gender is not None:
                inst.gender = data.gender
            if data.experience is not None:
                inst.experience = data.experience
            if data.fitness_level is not None:
                inst.fitness_level = data.fitness_level
            if data.rates is not None:
                inst.rates = data.rates
            if data.location is not None:
                inst.location = data.location
            if data.school is not None:
                new_sch = data.school.strip()
                old_sch = (inst.school or "").strip()
                if new_sch.lower() != old_sch.lower():
                    if new_sch.lower() == "individual / freelance coach":
                        inst.is_active = True
                        inst.approval_status = "approved"
                        inst.is_head_coach = False
                    else:
                        inst.approval_status = "pending"
                        inst.is_active = True
                        inst.is_head_coach = False
                inst.school = new_sch
                user.school_name = new_sch
            if data.languages is not None:
                inst.languages = json.dumps(data.languages) if isinstance(data.languages, list) else str(data.languages)
            if data.specializations is not None:
                inst.specializations = json.dumps(data.specializations) if isinstance(data.specializations, list) else str(data.specializations)
            if data.certifications is not None:
                inst.certifications = json.dumps(data.certifications) if isinstance(data.certifications, list) else str(data.certifications)

    # If Student, update linked Student details
    if user.role in ["athlete", "student", "user"]:
        st = None
        if user.id:
            st = db.query(Student).filter(Student.user_id == user.id).first()
        if not st and user.email:
            st = db.query(Student).filter(func.lower(Student.email) == user.email.lower().strip()).first()
        if st:
            if data.name is not None and data.name.strip():
                st.name = data.name.strip()
            if data.phone is not None:
                st.whatsapp_number = data.phone.strip()
            if data.image is not None and data.image.strip():
                st.image = data.image.strip()
            if data.bio is not None:
                st.bio = data.bio.strip()
            if data.dob is not None:
                st.dob = data.dob.strip()
                c_age = calculate_age_from_dob(data.dob)
                if c_age is not None:
                    st.age = c_age
            if data.gender is not None:
                st.gender = data.gender
            if data.level is not None:
                st.level = data.level
            if data.fitness_level is not None:
                st.fitness_level = data.fitness_level
            if data.stance is not None:
                st.stance = data.stance
            if data.emergency_contact_name is not None:
                st.emergency_contact_name = data.emergency_contact_name
            if data.emergency_contact_phone is not None:
                st.emergency_contact_phone = data.emergency_contact_phone
            if data.address is not None:
                st.address = data.address
            if data.bio is not None:
                st.bio = data.bio.strip()

    db.commit()
    db.refresh(user)

    return {
        "message": "Profile updated successfully",
        "user": make_user_response(user, db)
    }


@app.get("/api/proxy-image")
def proxy_image(url: str):
    import urllib.request
    from urllib.parse import urlparse
    from fastapi.responses import Response

    if not url or not url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Valid http/https image URL required")
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1") or host.startswith("169.254.") or host.startswith("10.") or host.startswith("192.168."):
        raise HTTPException(status_code=403, detail="Private/local URL not allowed")

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            content_type = resp.headers.get("Content-Type", "image/jpeg")
            if not content_type.startswith("image/"):
                content_type = "image/jpeg"
            data = resp.read()
            return Response(
                content=data,
                media_type=content_type,
                headers={"Cache-Control": "public, max-age=86400"}
            )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch image: {e}")


# ─── Razorpay & Public Booking Endpoints ─────────────────────────────────────

def _resolve_school_for_payment(db: OrmSession, school_id: Optional[int] = None, school_name: Optional[str] = None):
    if school_id:
        s = db.query(School).filter(School.id == school_id).first()
        if s:
            return s
    if school_name:
        clean = school_name.strip()
        s = db.query(School).filter(func.lower(School.name) == clean.lower()).first()
        if s:
            return s
        s = db.query(School).filter(School.name.ilike(f"%{clean}%")).first()
        if s:
            return s
    return None


def _parse_payment_config(school: Optional[School]) -> Dict[str, Any]:
    if not school or not school.payment_config_json:
        return {}
    try:
        data = json.loads(school.payment_config_json)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _serialize_public_booking(b: PublicBooking) -> Dict[str, Any]:
    try:
        participants = json.loads(b.participants_json or "[]")
    except Exception:
        participants = []
    try:
        activity = json.loads(b.activity_json or "[]")
    except Exception:
        activity = []
    return {
        "id": b.id,
        "ref": b.booking_ref,
        "booking_ref": b.booking_ref,
        "school_id": b.school_id,
        "school_name": b.school_name,
        "student_id": b.student_id,
        "serviceType": b.service_type,
        "service_type": b.service_type,
        "serviceName": b.service_name,
        "service_name": b.service_name,
        "date": b.date_str,
        "date_str": b.date_str,
        "time": b.time_str,
        "time_str": b.time_str,
        "durationMins": b.duration_mins,
        "duration_mins": b.duration_mins,
        "people": b.people,
        "amount": b.amount,
        "currency": b.currency,
        "paymentMethod": b.payment_method,
        "payment_status": b.payment_status,
        "status": b.status,
        "checkedIn": bool(b.checked_in),
        "checked_in": bool(b.checked_in),
        "razorpay_order_id": b.razorpay_order_id,
        "razorpay_payment_id": b.razorpay_payment_id,
        "instamojo_request_id": b.instamojo_request_id or "",
        "instamojo_payment_id": b.instamojo_payment_id or "",
        "upi_utr": b.upi_utr or "",
        "upi_proof_url": b.upi_proof_url or "",
        "customerName": b.customer_name,
        "customerEmail": b.customer_email,
        "customerPhone": b.customer_phone,
        "participants": participants,
        "emergencyContact": b.emergency_contact,
        "notes": b.notes,
        "refundAmount": b.refund_amount or 0.0,
        "refundStatus": b.refund_status or "",
        "activity": activity,
        "createdAt": b.created_at.isoformat() if b.created_at else None,
        "updatedAt": b.updated_at.isoformat() if b.updated_at else None,
    }


def _resolve_active_gateway_mode(cfg: Dict[str, Any]) -> Dict[str, Any]:
    key_id = (cfg.get("razorpay_key_id") or "").strip()
    key_secret = (cfg.get("razorpay_key_secret") or "").strip()
    rzp_enabled = cfg.get("enabled", True)
    rzp_ready = bool(key_id and key_secret and rzp_enabled)

    imojo_api_key = (cfg.get("instamojo_api_key") or "").strip()
    imojo_auth_token = (cfg.get("instamojo_auth_token") or "").strip()
    imojo_enabled = cfg.get("instamojo_enabled", True)
    imojo_ready = bool(imojo_api_key and imojo_auth_token and imojo_enabled)

    upi_id = (cfg.get("upi_id") or "").strip()
    upi_qr_url = (cfg.get("upi_qr_url") or "").strip()
    upi_enabled = cfg.get("upi_enabled", True)
    upi_ready = bool((upi_id or upi_qr_url) and upi_enabled)
    cash_ready = bool(cfg.get("cash_enabled", False))

    pref = (cfg.get("preferred_gateway") or "auto").strip().lower()
    if pref == "instamojo" and imojo_ready:
        mode = "instamojo"
    elif pref == "razorpay" and rzp_ready:
        mode = "razorpay"
    elif rzp_ready:
        mode = "razorpay"
    elif imojo_ready:
        mode = "instamojo"
    elif upi_ready:
        mode = "upi_manual"
    elif cash_ready:
        mode = "cash"
    else:
        mode = "none"

    return {
        "mode": mode,
        "rzp_ready": rzp_ready,
        "imojo_ready": imojo_ready,
        "upi_ready": upi_ready,
        "key_id": key_id,
        "key_secret": key_secret,
        "imojo_api_key": imojo_api_key,
        "imojo_auth_token": imojo_auth_token,
        "imojo_test_mode": bool(cfg.get("instamojo_test_mode", False)),
        "upi_id": upi_id,
        "upi_qr_url": upi_qr_url,
        "preferred_gateway": pref,
    }


def _instamojo_api_call(cfg: Dict[str, Any], method: str, path: str, payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    import urllib.request
    import urllib.parse
    import urllib.error

    api_key = (cfg.get("instamojo_api_key") or "").strip()
    auth_token = (cfg.get("instamojo_auth_token") or "").strip()
    if not api_key or not auth_token:
        raise HTTPException(status_code=400, detail="Instamojo API Key or Auth Token is missing for this school.")
    base = "https://test.instamojo.com/api/1.1" if cfg.get("instamojo_test_mode") else "https://api.instamojo.com/api/1.1"
    url = f"{base}{path}"
    data_bytes = urllib.parse.urlencode(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data_bytes,
        headers={
            "X-Api-Key": api_key,
            "X-Auth-Token": auth_token,
            "Accept": "application/json",
        },
        method=method.upper(),
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        raise HTTPException(status_code=502, detail=f"Instamojo error: {err_body}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Instamojo connection error: {e}")


@app.get("/api/school/payment-config")
def get_school_payment_config(
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    db: OrmSession = Depends(get_db),
):
    school = _resolve_school_for_payment(db, school_id=school_id, school_name=school_name)
    if not school:
        raise HTTPException(status_code=404, detail="School not found")
    cfg = _parse_payment_config(school)
    st = _resolve_active_gateway_mode(cfg)
    enabled = cfg.get("enabled", True)
    currency = (cfg.get("currency") or "INR").upper()
    upi_enabled = cfg.get("upi_enabled", True)
    imojo_enabled = cfg.get("instamojo_enabled", True)
    return {
        "school_id": school.id,
        "school_name": school.name,
        "configured": st["rzp_ready"],
        "enabled": bool(enabled),
        "gateway": st["mode"],
        "preferred_gateway": st["preferred_gateway"],
        "razorpay_key_id": st["key_id"],
        "has_secret": bool(st["key_secret"]),
        "instamojo_api_key": st["imojo_api_key"],
        "has_instamojo_token": bool(st["imojo_auth_token"]),
        "has_instamojo_salt": bool((cfg.get("instamojo_salt") or "").strip()),
        "instamojo_enabled": bool(imojo_enabled),
        "instamojo_test_mode": st["imojo_test_mode"],
        "instamojo_configured": st["imojo_ready"],
        "currency": currency,
        "upi_id": st["upi_id"],
        "upi_qr_url": st["upi_qr_url"],
        "upi_enabled": bool(upi_enabled),
        "upi_configured": st["upi_ready"],
        "cash_enabled": bool(cfg.get("cash_enabled", False)),
        "active_mode": st["mode"],
        "allow_advance_payment": bool(cfg.get("allow_advance_payment", False)),
        "advance_type": (cfg.get("advance_type") or "percent").lower(),
        "advance_value": float(cfg.get("advance_value") or 30),
    }


@app.post("/api/school/payment-config")
async def save_school_payment_config(request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    school = _resolve_school_for_payment(
        db,
        school_id=body.get("school_id"),
        school_name=body.get("school_name"),
    )
    if not school:
        raise HTTPException(status_code=404, detail="School not found")
    existing = _parse_payment_config(school)
    key_id = (body.get("razorpay_key_id") if body.get("razorpay_key_id") is not None else existing.get("razorpay_key_id") or "").strip()
    incoming_secret = body.get("razorpay_key_secret")
    key_secret = (incoming_secret.strip() if isinstance(incoming_secret, str) and incoming_secret.strip() else (existing.get("razorpay_key_secret") or "").strip())

    imojo_api_key = (body.get("instamojo_api_key") if body.get("instamojo_api_key") is not None else existing.get("instamojo_api_key") or "").strip()
    incoming_imojo_token = body.get("instamojo_auth_token")
    imojo_auth_token = (incoming_imojo_token.strip() if isinstance(incoming_imojo_token, str) and incoming_imojo_token.strip() else (existing.get("instamojo_auth_token") or "").strip())
    incoming_imojo_salt = body.get("instamojo_salt")
    imojo_salt = (incoming_imojo_salt.strip() if isinstance(incoming_imojo_salt, str) and incoming_imojo_salt.strip() else (existing.get("instamojo_salt") or "").strip())
    imojo_enabled = body.get("instamojo_enabled") if body.get("instamojo_enabled") is not None else existing.get("instamojo_enabled", True)
    imojo_test_mode = body.get("instamojo_test_mode") if body.get("instamojo_test_mode") is not None else existing.get("instamojo_test_mode", False)

    preferred_gateway = (body.get("preferred_gateway") or existing.get("preferred_gateway") or "auto").strip().lower()
    currency = (body.get("currency") or existing.get("currency") or "INR").strip().upper()
    enabled = body.get("enabled") if body.get("enabled") is not None else existing.get("enabled", True)
    upi_id = (body.get("upi_id") if body.get("upi_id") is not None else existing.get("upi_id") or "").strip()
    upi_qr_url = (body.get("upi_qr_url") if body.get("upi_qr_url") is not None else existing.get("upi_qr_url") or "").strip()
    upi_enabled = body.get("upi_enabled") if body.get("upi_enabled") is not None else existing.get("upi_enabled", True)
    cash_enabled = body.get("cash_enabled") if body.get("cash_enabled") is not None else existing.get("cash_enabled", False)
    allow_advance_payment = body.get("allow_advance_payment") if body.get("allow_advance_payment") is not None else existing.get("allow_advance_payment", False)
    advance_type = (body.get("advance_type") or existing.get("advance_type") or "percent").strip().lower()
    advance_value = float(body.get("advance_value") if body.get("advance_value") is not None else (existing.get("advance_value") or 30))

    new_cfg = {
        "gateway": preferred_gateway,
        "preferred_gateway": preferred_gateway,
        "razorpay_key_id": key_id,
        "razorpay_key_secret": key_secret,
        "instamojo_api_key": imojo_api_key,
        "instamojo_auth_token": imojo_auth_token,
        "instamojo_salt": imojo_salt,
        "instamojo_enabled": bool(imojo_enabled),
        "instamojo_test_mode": bool(imojo_test_mode),
        "currency": currency,
        "enabled": bool(enabled),
        "upi_id": upi_id,
        "upi_qr_url": upi_qr_url,
        "upi_enabled": bool(upi_enabled),
        "cash_enabled": bool(cash_enabled),
        "allow_advance_payment": bool(allow_advance_payment),
        "advance_type": advance_type,
        "advance_value": advance_value,
        "updated_at": datetime.utcnow().isoformat(),
    }
    school.payment_config_json = json.dumps(new_cfg)
    db.commit()
    st = _resolve_active_gateway_mode(new_cfg)
    return {
        "school_id": school.id,
        "school_name": school.name,
        "configured": st["rzp_ready"],
        "enabled": bool(enabled),
        "gateway": st["mode"],
        "preferred_gateway": st["preferred_gateway"],
        "razorpay_key_id": key_id,
        "has_secret": bool(key_secret),
        "instamojo_api_key": imojo_api_key,
        "has_instamojo_token": bool(imojo_auth_token),
        "has_instamojo_salt": bool(imojo_salt),
        "instamojo_enabled": bool(imojo_enabled),
        "instamojo_test_mode": bool(imojo_test_mode),
        "instamojo_configured": st["imojo_ready"],
        "currency": currency,
        "upi_id": upi_id,
        "upi_qr_url": upi_qr_url,
        "upi_enabled": bool(upi_enabled),
        "upi_configured": st["upi_ready"],
        "cash_enabled": bool(cash_enabled),
        "active_mode": st["mode"],
        "allow_advance_payment": bool(allow_advance_payment),
        "advance_type": advance_type,
        "advance_value": advance_value,
    }


@app.get("/api/public/payment-config")
def get_public_payment_config(
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    db: OrmSession = Depends(get_db),
):
    school = _resolve_school_for_payment(db, school_id=school_id, school_name=school_name)
    if not school:
        raise HTTPException(status_code=404, detail="School not found")
    cfg = _parse_payment_config(school)
    st = _resolve_active_gateway_mode(cfg)
    mode = st["mode"]

    cash_enabled = bool(cfg.get("cash_enabled", False))

    return {
        "school_id": school.id,
        "school_name": school.name,
        "configured": mode != "none" or cash_enabled,
        "mode": mode,
        "gateway": mode,
        "cash_enabled": cash_enabled,
        "razorpay_key_id": st["key_id"] if mode == "razorpay" else "",
        "instamojo_enabled": st["imojo_ready"],
        "instamojo_test_mode": st["imojo_test_mode"],
        "upi_id": st["upi_id"] if mode == "upi_manual" else "",
        "upi_qr_url": st["upi_qr_url"] if mode == "upi_manual" else "",
        "currency": (cfg.get("currency") or "INR").upper(),
        "allow_advance_payment": bool(cfg.get("allow_advance_payment", False)),
        "advance_type": (cfg.get("advance_type") or "percent").lower(),
        "advance_value": float(cfg.get("advance_value") or 30),
    }


@app.post("/api/public/razorpay/create-order")
async def create_public_razorpay_order(request: Request, db: OrmSession = Depends(get_db)):
    import base64
    import urllib.request
    import urllib.error

    body = await request.json()
    school = _resolve_school_for_payment(
        db,
        school_id=body.get("school_id"),
        school_name=body.get("school_name"),
    )
    if not school:
        raise HTTPException(status_code=404, detail="School not found")

    cfg = _parse_payment_config(school)
    key_id = (cfg.get("razorpay_key_id") or "").strip()
    key_secret = (cfg.get("razorpay_key_secret") or "").strip()
    enabled = cfg.get("enabled", True)
    if not (key_id and key_secret and enabled):
        raise HTTPException(status_code=400, detail="Online payment is not configured for this school yet.")

    amount_val = float(body.get("amount") or 0)
    amount_subunits = int(round(amount_val * 100))
    if amount_subunits < 100:
        raise HTTPException(status_code=400, detail="Invalid booking amount")

    currency = (body.get("currency") or cfg.get("currency") or "INR").strip().upper()
    booking_ref = (body.get("booking_ref") or f"ATH-{uuid.uuid4().hex[:6].upper()}").strip()

    order_payload = json.dumps({
        "amount": amount_subunits,
        "currency": currency,
        "receipt": booking_ref[:40],
        "notes": {
            "school_name": school.name,
            "service_name": str(body.get("service_name") or ""),
            "customer_email": str(body.get("customer_email") or ""),
        },
    }).encode("utf-8")

    auth_token = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    req = urllib.request.Request(
        "https://api.razorpay.com/v1/orders",
        data=order_payload,
        headers={
            "Authorization": f"Basic {auth_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            rzp_order = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        raise HTTPException(status_code=502, detail=f"Razorpay order creation failed: {err_body}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Razorpay connection error: {e}")

    participants = body.get("participants") or []
    activity = [{"at": datetime.utcnow().isoformat(), "text": "Booking initiated — awaiting Razorpay payment"}]
    booking = PublicBooking(
        booking_ref=booking_ref,
        school_id=school.id,
        school_name=school.name,
        service_type=str(body.get("service_type") or "Session"),
        service_name=str(body.get("service_name") or ""),
        date_str=str(body.get("date_str") or ""),
        time_str=str(body.get("time_str") or ""),
        duration_mins=int(body.get("duration_mins") or 120),
        people=int(body.get("people") or 1),
        amount=amount_val,
        currency=currency,
        payment_method="razorpay",
        payment_status="pending",
        status="pending",
        razorpay_order_id=rzp_order.get("id"),
        customer_name=str(body.get("customer_name") or ""),
        customer_email=str(body.get("customer_email") or ""),
        customer_phone=str(body.get("customer_phone") or ""),
        participants_json=json.dumps(participants),
        emergency_contact=str(body.get("emergency_contact") or ""),
        notes=str(body.get("notes") or ""),
        activity_json=json.dumps(activity),
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)

    return {
        "order_id": rzp_order.get("id"),
        "amount": rzp_order.get("amount"),
        "currency": rzp_order.get("currency"),
        "key_id": key_id,
        "booking_ref": booking.booking_ref,
    }


@app.post("/api/public/razorpay/verify")
async def verify_public_razorpay_payment(request: Request, db: OrmSession = Depends(get_db)):
    import hmac
    import hashlib

    body = await request.json()
    order_id = (body.get("razorpay_order_id") or "").strip()
    payment_id = (body.get("razorpay_payment_id") or "").strip()
    signature = (body.get("razorpay_signature") or "").strip()
    booking_ref = (body.get("booking_ref") or "").strip()

    if not order_id or not payment_id or not signature:
        raise HTTPException(status_code=400, detail="Missing Razorpay verification fields")

    booking = None
    if order_id:
        booking = db.query(PublicBooking).filter(PublicBooking.razorpay_order_id == order_id).first()
    if not booking and booking_ref:
        booking = db.query(PublicBooking).filter(PublicBooking.booking_ref == booking_ref).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    school = _resolve_school_for_payment(db, school_id=booking.school_id, school_name=booking.school_name)
    cfg = _parse_payment_config(school)
    key_secret = (cfg.get("razorpay_key_secret") or "").strip()
    if not key_secret:
        raise HTTPException(status_code=400, detail="School payment secret missing")

    expected = hmac.new(
        key_secret.encode("utf-8"),
        f"{order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected, signature):
        booking.payment_status = "failed"
        db.commit()
        raise HTTPException(status_code=400, detail="Payment signature verification failed")

    booking.payment_status = "paid"
    booking.status = "confirmed"
    booking.razorpay_payment_id = payment_id
    booking.razorpay_signature = signature
    if body.get("student_id"):
        booking.student_id = int(body["student_id"])
    try:
        act = json.loads(booking.activity_json or "[]")
    except Exception:
        act = []
    act.append({"at": datetime.utcnow().isoformat(), "text": f"Payment verified via Razorpay ({payment_id})"})
    booking.activity_json = json.dumps(act)
    db.commit()
    db.refresh(booking)

    return {"status": "paid", "booking": _serialize_public_booking(booking)}


def _verify_instamojo_payment_server(cfg: Dict[str, Any], payment_request_id: str, payment_id: str) -> bool:
    resp = _instamojo_api_call(cfg, "GET", f"/payment-requests/{payment_request_id}/{payment_id}/")
    pr = resp.get("payment_request") or {}
    payment_obj = pr.get("payment")
    if isinstance(payment_obj, dict):
        if str(payment_obj.get("status") or "").strip().lower() == "credit":
            return True
    # Fallback: query the payment_request itself and scan payments[]
    resp2 = _instamojo_api_call(cfg, "GET", f"/payment-requests/{payment_request_id}/")
    pr2 = resp2.get("payment_request") or {}
    for p in (pr2.get("payments") or []):
        if str(p.get("payment_id") or "").strip() == payment_id and str(p.get("status") or "").strip().lower() == "credit":
            return True
    if str(pr2.get("status") or "").strip().lower() == "completed":
        return True
    return False


@app.post("/api/public/instamojo/create-request")
async def create_public_instamojo_request(request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    school = _resolve_school_for_payment(
        db,
        school_id=body.get("school_id"),
        school_name=body.get("school_name"),
    )
    if not school:
        raise HTTPException(status_code=404, detail="School not found")

    cfg = _parse_payment_config(school)
    st = _resolve_active_gateway_mode(cfg)
    if not st["imojo_ready"]:
        raise HTTPException(status_code=400, detail="Instamojo is not configured or enabled for this school.")

    amount_inr = float(body.get("amount") or 0)
    if amount_inr < 9:
        raise HTTPException(status_code=400, detail="Instamojo requires a minimum payment amount of ₹9.00")

    purpose_raw = (body.get("service_name") or body.get("purpose") or f"{school.name} Booking").strip()
    purpose = (purpose_raw[:28] if len(purpose_raw) > 28 else purpose_raw) or "Surf Booking"

    import re as _re
    raw_phone = str(body.get("customer_phone") or "").strip()
    digits = _re.sub(r"\D", "", raw_phone)
    clean_phone = digits[-10:] if len(digits) >= 10 else ""

    imojo_payload = {
        "purpose": purpose,
        "amount": f"{amount_inr:.2f}",
        "send_email": "false",
        "send_sms": "false",
        "allow_repeated_payments": "false",
    }
    buyer_name = (body.get("customer_name") or "").strip()
    buyer_email = (body.get("customer_email") or "").strip()
    redirect_url = (body.get("redirect_url") or "").strip()
    if buyer_name:
        imojo_payload["buyer_name"] = buyer_name[:75]
    if buyer_email and "@" in buyer_email:
        imojo_payload["email"] = buyer_email[:75]
    if clean_phone:
        imojo_payload["phone"] = clean_phone
    if redirect_url.startswith("http://") or redirect_url.startswith("https://"):
        imojo_payload["redirect_url"] = redirect_url

    resp = _instamojo_api_call(cfg, "POST", "/payment-requests/", imojo_payload)
    pr = resp.get("payment_request") or {}
    req_id = (pr.get("id") or "").strip()
    longurl = (pr.get("longurl") or "").strip()
    if not req_id or not longurl:
        raise HTTPException(status_code=502, detail=f"Instamojo did not return a payment URL: {resp}")

    for_balance = bool(body.get("for_balance"))
    booking_ref = (body.get("booking_ref") or f"ATH-{int(datetime.utcnow().timestamp()) % 1000000}").strip()

    if for_balance:
        existing_b = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == booking_ref.lower()).first()
        if existing_b:
            existing_b.instamojo_request_id = req_id
            db.commit()
    else:
        activity = [{"at": datetime.utcnow().isoformat(), "text": "Booking initiated — awaiting Instamojo payment"}]
        booking = PublicBooking(
            booking_ref=booking_ref,
            school_id=school.id,
            school_name=school.name,
            student_id=body.get("student_id"),
            service_type=body.get("service_type") or "Session",
            service_name=body.get("service_name") or "Surf Session",
            date_str=body.get("date_str") or "",
            time_str=body.get("time_str") or "",
            duration_mins=int(body.get("duration_mins") or 120),
            people=int(body.get("people") or 1),
            amount=amount_inr,
            currency=(cfg.get("currency") or body.get("currency") or "INR").upper(),
            payment_method="instamojo",
            payment_status="pending",
            status="pending_payment",
            checked_in=False,
            instamojo_request_id=req_id,
            customer_name=buyer_name,
            customer_email=buyer_email,
            customer_phone=raw_phone,
            participants_json=json.dumps(body.get("participants") or []),
            emergency_contact=body.get("emergency_contact") or "",
            notes=body.get("notes") or "",
            activity_json=json.dumps(activity),
        )
        db.add(booking)
        db.commit()
        db.refresh(booking)

    return {
        "booking_ref": booking_ref,
        "payment_request_id": req_id,
        "longurl": longurl,
        "amount": amount_inr,
        "currency": (cfg.get("currency") or "INR").upper(),
        "test_mode": st["imojo_test_mode"],
    }


@app.post("/api/public/instamojo/verify")
async def verify_public_instamojo_payment(request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    payment_request_id = (body.get("payment_request_id") or "").strip()
    payment_id = (body.get("payment_id") or "").strip()
    booking_ref = (body.get("booking_ref") or "").strip()

    if not payment_request_id or not payment_id:
        raise HTTPException(status_code=400, detail="Missing Instamojo payment_request_id or payment_id")

    booking = db.query(PublicBooking).filter(PublicBooking.instamojo_request_id == payment_request_id).first()
    if not booking and booking_ref:
        booking = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == booking_ref.lower()).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found for this Instamojo request")

    school = _resolve_school_for_payment(db, school_id=booking.school_id, school_name=booking.school_name)
    cfg = _parse_payment_config(school)
    if not _verify_instamojo_payment_server(cfg, payment_request_id, payment_id):
        raise HTTPException(status_code=400, detail="Instamojo payment could not be verified as Credit")

    booking.payment_status = "paid"
    booking.status = "confirmed"
    booking.instamojo_request_id = payment_request_id
    booking.instamojo_payment_id = payment_id
    if body.get("student_id"):
        booking.student_id = int(body["student_id"])
    try:
        act = json.loads(booking.activity_json or "[]")
    except Exception:
        act = []
    act.append({"at": datetime.utcnow().isoformat(), "text": f"Payment verified via Instamojo ({payment_id})"})
    booking.activity_json = json.dumps(act)
    db.commit()
    db.refresh(booking)

    return {"status": "paid", "booking": _serialize_public_booking(booking)}


@app.get("/api/school/bookings")
def list_school_bookings(
    school_id: Optional[int] = None,
    school_name: Optional[str] = None,
    include_proof: bool = True,
    db: OrmSession = Depends(get_db),
    auth: Dict[str, Any] = Depends(require_auth)
):
    if auth.get("is_student"):
        raise HTTPException(status_code=403, detail="Access denied")
    if not school_id and not (school_name and school_name.strip()):
        return {"bookings": []}
    if school_name:
        _assert_school_access(auth, school_name)
    q = db.query(PublicBooking)
    if school_id:
        q = q.filter(PublicBooking.school_id == school_id)
    elif school_name:
        clean_sch = school_name.strip().lower()
        sch_row = db.query(School).filter(func.lower(func.trim(School.name)) == clean_sch).first()
        if sch_row:
            q = q.filter(
                or_(
                    PublicBooking.school_id == sch_row.id,
                    func.lower(func.trim(PublicBooking.school_name)) == clean_sch,
                )
            )
        else:
            q = q.filter(func.lower(func.trim(PublicBooking.school_name)) == clean_sch)
    rows = q.order_by(PublicBooking.created_at.desc()).all()
    serialized = []
    for b in rows:
        item = _serialize_public_booking(b)
        if not include_proof:
            item["upi_proof_url"] = ""
        serialized.append(item)
    return {"bookings": serialized}


@app.get("/api/public/bookings/{ref}")
def get_public_booking(ref: str, db: OrmSession = Depends(get_db)):
    b = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == ref.strip().lower()).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    return {"booking": _serialize_public_booking(b)}


@app.post("/api/public/bookings/{ref}/pay-balance")
async def pay_booking_balance(ref: str, request: Request, db: OrmSession = Depends(get_db)):
    import hmac
    import hashlib
    import re

    b = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == ref.strip().lower()).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")

    body = await request.json()
    method = (body.get("payment_method") or "razorpay").strip().lower()
    bal_amount = float(body.get("amount") or 0)
    if bal_amount <= 0:
        raise HTTPException(status_code=400, detail="Valid balance amount is required")

    try:
        act = json.loads(b.activity_json or "[]")
    except Exception:
        act = []

    if method == "cash":
        b.notes = re.sub(r"Balance Due:\s*₹[0-9.,]+", "Balance Cash Pending", b.notes or "")
        act.append({"at": datetime.utcnow().isoformat(), "text": f"Balance of ₹{bal_amount:.2f} requested via Cash at school — awaiting school approval"})
        b.activity_json = json.dumps(act)
        db.commit()
        db.refresh(b)
        return {"status": "pending_verification", "booking": _serialize_public_booking(b)}

    if method == "upi_manual":
        upi_utr = (body.get("upi_utr") or "").strip()
        if not upi_utr:
            raise HTTPException(status_code=400, detail="UPI UTR / Reference ID is required")
        b.notes = re.sub(r"Balance Due:\s*₹[0-9.,]+", f"Balance UPI Pending (UTR: {upi_utr})", b.notes or "")
        act.append({"at": datetime.utcnow().isoformat(), "text": f"Balance of ₹{bal_amount:.2f} submitted via UPI (UTR: {upi_utr}) — awaiting school verification"})
        b.activity_json = json.dumps(act)
        db.commit()
        db.refresh(b)
        return {"status": "pending_verification", "booking": _serialize_public_booking(b)}

    if method == "instamojo":
        payment_request_id = (body.get("payment_request_id") or "").strip()
        payment_id = (body.get("payment_id") or "").strip()
        if not payment_request_id or not payment_id:
            raise HTTPException(status_code=400, detail="Missing Instamojo verification fields")
        school = _resolve_school_for_payment(db, school_id=b.school_id, school_name=b.school_name)
        cfg = _parse_payment_config(school)
        if not _verify_instamojo_payment_server(cfg, payment_request_id, payment_id):
            raise HTTPException(status_code=400, detail="Instamojo balance payment not verified as Credit")
        b.amount = float(b.amount or 0) + bal_amount
        b.payment_status = "paid"
        b.instamojo_request_id = payment_request_id
        b.instamojo_payment_id = payment_id
        b.notes = re.sub(r"Balance Due:\s*₹[0-9.,]+", f"Balance Paid in Full (₹{bal_amount:.2f})", b.notes or "")
        act.append({"at": datetime.utcnow().isoformat(), "text": f"Remaining balance of ₹{bal_amount:.2f} paid via Instamojo ({payment_id})"})
        b.activity_json = json.dumps(act)
        db.commit()
        db.refresh(b)
        return {"status": "paid", "booking": _serialize_public_booking(b)}

    order_id = (body.get("razorpay_order_id") or "").strip()
    payment_id = (body.get("razorpay_payment_id") or "").strip()
    signature = (body.get("razorpay_signature") or "").strip()
    if not order_id or not payment_id or not signature:
        raise HTTPException(status_code=400, detail="Missing Razorpay verification fields")

    school = _resolve_school_for_payment(db, school_id=b.school_id, school_name=b.school_name)
    cfg = _parse_payment_config(school)
    key_secret = (cfg.get("razorpay_key_secret") or "").strip()
    if not key_secret:
        raise HTTPException(status_code=400, detail="School payment secret missing")

    expected = hmac.new(
        key_secret.encode("utf-8"),
        f"{order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature")

    b.amount = float(b.amount or 0) + bal_amount
    b.payment_status = "paid"
    b.razorpay_payment_id = payment_id
    b.notes = re.sub(r"Balance Due:\s*₹[0-9.,]+", f"Balance Paid in Full (₹{bal_amount:.2f})", b.notes or "")
    act.append({"at": datetime.utcnow().isoformat(), "text": f"Remaining balance of ₹{bal_amount:.2f} paid via Razorpay ({payment_id})"})
    b.activity_json = json.dumps(act)
    db.commit()
    db.refresh(b)
    return {"status": "paid", "booking": _serialize_public_booking(b)}


@app.patch("/api/school/bookings/{ref}")
async def update_school_booking(ref: str, request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    b = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == ref.strip().lower()).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")

    if body.get("status") is not None:
        b.status = str(body["status"])
    if body.get("payment_status") is not None:
        b.payment_status = str(body["payment_status"])
    if body.get("checked_in") is not None:
        b.checked_in = bool(body["checked_in"])
    elif body.get("checkedIn") is not None:
        b.checked_in = bool(body["checkedIn"])
    if body.get("student_id") is not None:
        b.student_id = int(body["student_id"])
    date_updated = body.get("date") is not None
    time_updated = body.get("time") is not None
    if date_updated:
        b.date_str = str(body["date"])
    if time_updated:
        b.time_str = str(body["time"])
    if date_updated or time_updated:
        st = None
        if b.student_id:
            st = db.query(Student).filter(Student.id == b.student_id).first()
        if not st and b.customer_email and b.customer_email.strip():
            st = db.query(Student).filter(func.lower(Student.email) == b.customer_email.strip().lower()).first()
        if st:
            if date_updated and b.date_str:
                st.start_date = str(b.date_str).strip()
            if time_updated and b.time_str:
                clean_slot = re.sub(r"\s*\(\d+m\)\s*", "", str(b.time_str), flags=re.IGNORECASE).strip()
                if clean_slot:
                    st.session_time = clean_slot
    if body.get("refundAmount") is not None:
        b.refund_amount = float(body["refundAmount"])
    if body.get("refundStatus") is not None:
        b.refund_status = str(body["refundStatus"])
    if body.get("notes") is not None:
        b.notes = str(body["notes"])
    if body.get("activity") is not None and isinstance(body["activity"], list):
        b.activity_json = json.dumps(body["activity"])
    elif body.get("activity_note"):
        try:
            act = json.loads(b.activity_json or "[]")
        except Exception:
            act = []
        act.append({"at": datetime.utcnow().isoformat(), "text": str(body["activity_note"])})
        b.activity_json = json.dumps(act)

    db.commit()
    db.refresh(b)
    return {"booking": _serialize_public_booking(b)}


@app.get("/api/public/check-email")
def check_public_email_availability(email: str, db: OrmSession = Depends(get_db)):
    clean_email = (email or "").lower().strip()
    if not clean_email or "@" not in clean_email:
        raise HTTPException(status_code=400, detail="Valid email is required")
    existing = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if existing and not getattr(existing, "deletion_scheduled_at", None):
        role_label = "Student" if existing.role == "athlete" else ("Coach" if existing.role == "coach" else "School Admin")
        return {
            "available": False,
            "message": f"This email is already registered as {role_label}. Please log in or use a different email.",
        }
    existing_st = db.query(Student).filter(func.lower(Student.email) == clean_email).first()
    if existing_st:
        return {
            "available": False,
            "message": "This email is already registered for a student. Please use a different email.",
        }
    return {"available": True, "message": "Email is available"}


def _create_manual_pending_booking(body: Dict[str, Any], db: OrmSession, is_cash: bool = False):
    school = _resolve_school_for_payment(
        db,
        school_id=body.get("school_id"),
        school_name=body.get("school_name"),
    )
    if not school:
        raise HTTPException(status_code=404, detail="School not found")

    upi_utr = "CASH" if is_cash else (body.get("upi_utr") or "").strip()
    if not is_cash and not upi_utr:
        raise HTTPException(status_code=400, detail="UPI UTR / Transaction Reference ID is required")

    service_type_val = str(body.get("service_type") or "Session").strip()
    extras_list = body.get("extras") if isinstance(body.get("extras"), list) else []
    has_session_service = (
        service_type_val.lower() == "session"
        or any(str((ex or {}).get("type") or "").strip().lower() == "session" for ex in extras_list)
    )

    booking_ref = (body.get("booking_ref") or f"ATH-{uuid.uuid4().hex[:6].upper()}").strip()
    participants = body.get("participants") or []
    student_id = body.get("student_id")
    if student_id:
        st = db.query(Student).filter(Student.id == int(student_id)).first()
        if st:
            target_approval = "pending" if has_session_service else "approved"
            st.approval_status = target_approval
            if st.user_id:
                usr = db.query(User).filter(User.id == st.user_id).first()
                if usr:
                    usr.approval_status = target_approval

    activity_text = (
        "Cash at school payment requested — awaiting cash collection & school approval"
        if is_cash
        else f"UPI payment request submitted (UTR: {upi_utr}) — awaiting school verification"
    )
    booking = PublicBooking(
        booking_ref=booking_ref,
        school_id=school.id,
        school_name=school.name,
        student_id=int(student_id) if student_id else None,
        service_type=service_type_val,
        service_name=str(body.get("service_name") or ""),
        date_str=str(body.get("date_str") or ""),
        time_str=str(body.get("time_str") or ""),
        duration_mins=int(body.get("duration_mins") or 120),
        people=int(body.get("people") or 1),
        amount=float(body.get("amount") or 0),
        currency=str(body.get("currency") or "INR").upper(),
        payment_method="cash" if is_cash else "upi_manual",
        payment_status="pending_verification",
        status="pending_approval",
        upi_utr=upi_utr,
        upi_proof_url="" if is_cash else str(body.get("upi_proof_url") or ""),
        customer_name=str(body.get("customer_name") or ""),
        customer_email=str(body.get("customer_email") or ""),
        customer_phone=str(body.get("customer_phone") or ""),
        participants_json=json.dumps(participants),
        emergency_contact=str(body.get("emergency_contact") or ""),
        notes=str(body.get("notes") or ""),
        activity_json=json.dumps([{"at": datetime.utcnow().isoformat(), "text": activity_text}]),
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return {"status": "pending_verification", "booking": _serialize_public_booking(booking)}


@app.post("/api/public/upi/submit-request")
async def submit_public_upi_request(request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    return _create_manual_pending_booking(body, db, is_cash=False)


@app.post("/api/public/cash/submit-request")
async def submit_public_cash_request(request: Request, db: OrmSession = Depends(get_db)):
    body = await request.json()
    return _create_manual_pending_booking(body, db, is_cash=True)


@app.post("/api/school/bookings/{ref}/approve-upi")
def approve_school_upi_booking(ref: str, db: OrmSession = Depends(get_db)):
    b = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == ref.strip().lower()).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")

    b.payment_status = "paid"
    b.status = "confirmed"
    if b.student_id:
        st = db.query(Student).filter(Student.id == b.student_id).first()
        if st:
            st.approval_status = "approved"
            if st.user_id:
                usr = db.query(User).filter(User.id == st.user_id).first()
                if usr:
                    usr.approval_status = "approved"
                    usr.is_active = True

    try:
        act = json.loads(b.activity_json or "[]")
    except Exception:
        act = []
    notes_str = b.notes or ""
    if re.search(r"Balance (UPI|Cash) Pending", notes_str, re.IGNORECASE):
        is_cash_bal = bool(re.search(r"Balance Cash Pending", notes_str, re.IGNORECASE))
        bal_utr_m = re.search(r"Balance UPI Pending\s*\(UTR:\s*([^)]+)\)", notes_str, re.IGNORECASE)
        bal_utr = bal_utr_m.group(1).strip() if bal_utr_m else "N/A"
        tot_m = re.search(r"Total:\s*₹([0-9.,]+)", notes_str, re.IGNORECASE)
        adv_m = re.search(r"Advance Paid:\s*₹([0-9.,]+)", notes_str, re.IGNORECASE)
        tot_val = float(tot_m.group(1).replace(",", "")) if tot_m else 0.0
        adv_val = float(adv_m.group(1).replace(",", "")) if adv_m else float(b.amount or 0)
        bal_val = max(0.0, tot_val - adv_val) if tot_val > 0 else 0.0
        if bal_val > 0:
            b.amount = float(b.amount or 0) + bal_val
        b.notes = re.sub(
            r"Balance UPI Pending\s*\(UTR:\s*[^)]+\)|Balance Cash Pending",
            f"Balance Paid in Full (₹{bal_val:.2f})",
            notes_str,
            flags=re.IGNORECASE,
        )
        if is_cash_bal:
            act.append({"at": datetime.utcnow().isoformat(), "text": f"Balance Cash payment of ₹{bal_val:.2f} collected & approved by school"})
        else:
            act.append({"at": datetime.utcnow().isoformat(), "text": f"Balance UPI payment of ₹{bal_val:.2f} verified & approved (UTR: {bal_utr})"})
    elif b.payment_method == "cash":
        act.append({"at": datetime.utcnow().isoformat(), "text": "Cash payment collected & approved by school"})
    else:
        act.append({"at": datetime.utcnow().isoformat(), "text": f"UPI payment verified & approved (UTR: {b.upi_utr or 'N/A'})"})
    b.activity_json = json.dumps(act)
    db.commit()
    db.refresh(b)
    return {"status": "paid", "booking": _serialize_public_booking(b)}


@app.post("/api/school/bookings/{ref}/reject-upi")
async def reject_school_upi_booking(ref: str, request: Request, db: OrmSession = Depends(get_db)):
    b = db.query(PublicBooking).filter(func.lower(PublicBooking.booking_ref) == ref.strip().lower()).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")

    reason = ""
    try:
        body = await request.json()
        reason = (body.get("reason") or "").strip()
    except Exception:
        pass

    b.payment_status = "rejected"
    b.status = "cancelled"
    try:
        act = json.loads(b.activity_json or "[]")
    except Exception:
        act = []
    if b.payment_method == "cash":
        act.append({"at": datetime.utcnow().isoformat(), "text": f"Cash booking rejected{f': {reason}' if reason else ''}"})
    else:
        act.append({"at": datetime.utcnow().isoformat(), "text": f"UPI payment rejected{f': {reason}' if reason else ''}"})
    b.activity_json = json.dumps(act)
    db.commit()
    db.refresh(b)
    return {"status": "rejected", "booking": _serialize_public_booking(b)}


@app.get("/api/students/{student_ref}/public-bookings")
def get_student_public_bookings(student_ref: str, db: OrmSession = Depends(get_db), auth: Dict[str, Any] = Depends(require_auth)):
    ref_clean = (student_ref or "").strip()
    if ref_clean.isdigit():
        st = db.query(Student).filter(Student.id == int(ref_clean)).first()
    else:
        st = db.query(Student).filter(func.lower(Student.unique_code) == ref_clean.lower()).first()
    resolved_sid = st.id if st else (int(ref_clean) if ref_clean.isdigit() else -1)
    if st:
        _assert_student_access(auth, st)
    elif auth.get("is_student") and auth.get("student_id") != resolved_sid:
        raise HTTPException(status_code=403, detail="Access denied")
    q = db.query(PublicBooking)
    if st and st.email:
        q = q.filter(
            or_(
                PublicBooking.student_id == resolved_sid,
                func.lower(PublicBooking.customer_email) == st.email.strip().lower(),
            )
        )
    else:
        q = q.filter(PublicBooking.student_id == resolved_sid)
    rows = q.order_by(PublicBooking.created_at.desc()).all()
    return {"bookings": [_serialize_public_booking(b) for b in rows]}






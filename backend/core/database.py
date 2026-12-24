import os
from pathlib import Path
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=True)

client = None
db = None

def get_db():
    global client, db
    if db is None:
        mongo_url = os.environ.get("MONGO_URL") or os.environ.get("MONGODB_URI")
        if not mongo_url:
            raise RuntimeError("Missing MONGO_URL or MONGODB_URI in environment")
        db_name = os.environ.get("DB_NAME", "pinslib")
        client = AsyncIOMotorClient(mongo_url)
        db = client[db_name]
    return db
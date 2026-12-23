import os
from motor.motor_asyncio import AsyncIOMotorClient

client = None
db = None

def get_db():
    global client, db
    if db is None:
        mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
        db_name = os.environ.get('DB_NAME', 'bibliotheca_pro')
        client = AsyncIOMotorClient(mongo_url)
        db = client[db_name]
    return db

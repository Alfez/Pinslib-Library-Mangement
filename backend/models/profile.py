from pydantic import BaseModel
from typing import Optional


class ProfileUpdate(BaseModel):
    name: str
    picture: Optional[str] = None

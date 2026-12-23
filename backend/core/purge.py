from core.database import get_db

SKIP = {"users", "libraries", "cron_runs", "messages", "owner_query_messages", "seats"}


async def _purge_users(db, user_ids: list[str]) -> dict:
    if not user_ids:
        return {}
    counts = {}
    await db.seats.update_many(
        {"assigned_user_id": {"$in": user_ids}},
        {"$set": {"status": "VACANT", "assigned_user_id": None}},
    )
    threads = [t["thread_id"] async for t in db.message_threads.find({"student_id": {"$in": user_ids}}, {"thread_id": 1})]
    if threads:
        counts["messages"] = (await db.messages.delete_many({"thread_id": {"$in": threads}})).deleted_count
    await db.messages.delete_many({"sender_id": {"$in": user_ids}})
    for name in await db.list_collection_names():
        if name in SKIP:
            continue
        res = await db[name].delete_many({"$or": [{"user_id": {"$in": user_ids}}, {"student_id": {"$in": user_ids}}]})
        if res.deleted_count:
            counts[name] = res.deleted_count
    counts["users"] = (await db.users.delete_many({"user_id": {"$in": user_ids}})).deleted_count
    return counts


async def purge_student(user_id: str) -> dict:
    return await _purge_users(get_db(), [user_id])


async def purge_library(library_id: str) -> dict:
    db = get_db()
    library = await db.libraries.find_one({"library_id": library_id}, {"_id": 0, "owner_user_id": 1})
    user_ids = [u["user_id"] async for u in db.users.find({"library_id": library_id}, {"user_id": 1})]
    if library and library.get("owner_user_id") and library["owner_user_id"] not in user_ids:
        user_ids.append(library["owner_user_id"])
    counts = await _purge_users(db, user_ids)
    queries = [q["query_id"] async for q in db.owner_queries.find({"library_id": library_id}, {"query_id": 1})]
    if queries:
        counts["owner_query_messages"] = (await db.owner_query_messages.delete_many({"query_id": {"$in": queries}})).deleted_count
    threads = [t["thread_id"] async for t in db.message_threads.find({"library_id": library_id}, {"thread_id": 1})]
    if threads:
        await db.messages.delete_many({"thread_id": {"$in": threads}})
    for name in await db.list_collection_names():
        if name in {"users", "libraries", "cron_runs"}:
            continue
        res = await db[name].delete_many({"library_id": library_id})
        if res.deleted_count:
            counts[name] = counts.get(name, 0) + res.deleted_count
    counts["libraries"] = (await db.libraries.delete_one({"library_id": library_id})).deleted_count
    return counts

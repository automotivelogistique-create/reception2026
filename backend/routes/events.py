import asyncio
import json
from uuid import uuid4

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

router = APIRouter(tags=["events"])


class EventBus:
    def __init__(self):
        self._subscribers: dict[str, asyncio.Queue] = {}

    def subscribe(self) -> str:
        sid = uuid4().hex
        self._subscribers[sid] = asyncio.Queue(maxsize=100)
        return sid

    def unsubscribe(self, sid: str):
        self._subscribers.pop(sid, None)

    async def publish(self, event: str, data: dict | None = None):
        payload = f"event: {event}\n"
        if data is not None:
            payload += f"data: {json.dumps(data)}\n"
        payload += "\n"
        stale = []
        for sid, q in self._subscribers.items():
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                stale.append(sid)
        for sid in stale:
            self.unsubscribe(sid)

    async def events(self, sid: str):
        q = self._subscribers.get(sid)
        if not q:
            return
        try:
            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=30)
                    yield msg
                except asyncio.TimeoutError:
                    yield "event: ping\ndata: {}\n\n"
        finally:
            self.unsubscribe(sid)


def get_event_bus(request: Request):
    return request.app.state.event_bus


async def verify_token(request: Request):
    token = request.query_params.get("token")
    if not token:
        from fastapi import HTTPException, status
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token requis")
    from auth import decode_token
    user = decode_token(token)
    if not user:
        from fastapi import HTTPException, status
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token invalide")
    return user


@router.get("/api/events")
async def sse(
    request: Request,
    bus: EventBus = Depends(get_event_bus),
    user: dict = Depends(verify_token),
):
    sid = bus.subscribe()
    return StreamingResponse(
        bus.events(sid),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )

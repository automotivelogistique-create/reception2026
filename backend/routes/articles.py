from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from database import get_db
from models import Article
from schemas import ArticleCreate, ArticleOut
from auth import require_right, get_current_user

router = APIRouter(prefix="/api/articles", tags=["articles"])


@router.get("/", response_model=list[ArticleOut])
async def list_articles(q: str = Query(""), db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    stmt = select(Article).order_by(Article.code)
    if q:
        stmt = stmt.where(Article.code.ilike(f"%{q}%") | Article.designation.ilike(f"%{q}%"))
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("/", response_model=ArticleOut, status_code=201)
async def create_article(data: ArticleCreate, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_articles"))):
    article = Article(
        code=data.code,
        designation=data.designation,
        unit=data.unit,
        weight=data.weight,
    )
    db.add(article)
    await db.commit()
    await db.refresh(article)
    return article


@router.delete("/{article_id}", status_code=204)
async def delete_article(article_id: UUID, db: AsyncSession = Depends(get_db), current_user=Depends(require_right("manage_articles"))):
    result = await db.execute(select(Article).where(Article.id == article_id))
    article = result.scalar_one_or_none()
    if not article:
        raise HTTPException(status_code=404, detail="Article non trouve")
    await db.delete(article)
    await db.commit()

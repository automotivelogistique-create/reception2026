from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Article, ArticleMovement
from schemas import ArticleCreate, ArticleOut, ArticleMovementOut
from auth_jwt import get_current_user_optional

router = APIRouter(prefix="/api/articles", tags=["articles"])

@router.get("/", response_model=list[ArticleOut])
def list_articles(q: str = "", category: str = "", status: str = "", db: Session = Depends(get_db)):
    query = db.query(Article)
    if q:
        query = query.filter(Article.code.contains(q) | Article.designation.contains(q))
    if category:
        query = query.filter(Article.category == category)
    if status:
        query = query.filter(Article.status == status)
    return query.order_by(Article.code).all()

@router.get("/{article_id}", response_model=ArticleOut)
def get_article(article_id: int, db: Session = Depends(get_db)):
    article = db.query(Article).filter(Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article non trouvé")
    return article

@router.post("/", response_model=ArticleOut)
def create_article(data: ArticleCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    article = Article(**data.model_dump())
    db.add(article)
    db.commit()
    db.refresh(article)
    return article

@router.put("/{article_id}", response_model=ArticleOut)
def update_article(article_id: int, data: ArticleCreate, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    article = db.query(Article).filter(Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article non trouvé")
    for key, val in data.model_dump(exclude_unset=True).items():
        setattr(article, key, val)
    db.commit()
    db.refresh(article)
    return article

@router.delete("/{article_id}")
def delete_article(article_id: int, db: Session = Depends(get_db), user=Depends(get_current_user_optional)):
    article = db.query(Article).filter(Article.id == article_id).first()
    if not article:
        raise HTTPException(status_code=404, detail="Article non trouvé")
    db.delete(article)
    db.commit()
    return {"detail": "Supprimé"}

@router.get("/{article_id}/movements", response_model=list[ArticleMovementOut])
def article_movements(article_id: int, days: int = 30, db: Session = Depends(get_db)):
    from datetime import datetime, timedelta
    cutoff = datetime.utcnow() - timedelta(days=days)
    return db.query(ArticleMovement).filter(
        ArticleMovement.article_id == article_id,
        ArticleMovement.moved_at >= cutoff.date()
    ).order_by(ArticleMovement.moved_at.asc()).all()

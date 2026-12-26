from fastapi import FastAPI
from pydantic import BaseModel, Field
from sklearn.ensemble import IsolationForest

app = FastAPI()


class Activity(BaseModel):
    userid: str
    volume: int = Field(ge=0)
    ratio: float = Field(ge=0, le=1)
    jump: int = Field(ge=0)


@app.post("/alerts")
def alerts(rows: list[Activity]):
    if len(rows) < 20:
        return []
    features = [[r.volume, r.ratio, r.jump] for r in rows]
    model = IsolationForest(random_state=42, contamination=0.02)
    return [row.userid for row, label in zip(rows, model.fit_predict(features)) if label == -1]

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY brain.py .
# Needs GEMINI_API_KEY, VOQALIZE_AGENT_SECRET, VOQALIZE_CORTEX_URL (and optionally VOQAL_GEMINI_MODEL).
CMD ["python", "brain.py"]

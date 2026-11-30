FROM python:3.11-slim

WORKDIR /app
COPY . .

ENV PORT=7860
ENV HOST=0.0.0.0
ENV TRUST_PROXY=1

EXPOSE 7860
CMD ["python", "server.py"]

"""
server.py wrapper for backward compatibility.
Runs the primary Flask backend implementation in app.py.
"""
from app import app, PORT

if __name__ == "__main__":
    print(f"Starting ReplyAI backend via server.py wrapper on port {PORT}...")
    app.run(host="0.0.0.0", port=PORT, debug=True)

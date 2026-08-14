import os
import sys
import json
import base64
import secrets
import urllib.parse
import urllib.request
import urllib.error
from flask import Flask, request, jsonify, render_template, redirect, url_for, session, send_from_directory

# Try loading .env file if python-dotenv is installed
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

app = Flask(__name__, static_folder='.', static_url_path='')

# Secret key for encrypting Flask session cookies
app.secret_key = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32)

# Application-level Google OAuth configuration
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
PORT = int(os.environ.get("PORT", 8000))

# Server-side token storage (In-memory token store keyed by user_id 'sub')
# In production, this can be backed by Redis or an encrypted database.
# Structure: USER_TOKENS[user_id] = { access_token, refresh_token, email, name, is_mock }
USER_TOKENS = {}

# --------------------------------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------------------------------

def refresh_user_access_token(user_id):
    """Refreshes Google access token using stored refresh token for user_id."""
    user_data = USER_TOKENS.get(user_id)
    if not user_data:
        return None
    
    refresh_token = user_data.get("refresh_token")
    if not refresh_token or user_data.get("is_mock"):
        return user_data.get("access_token")
    
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        return None
        
    url = "https://oauth2.googleapis.com/token"
    payload = urllib.parse.urlencode({
        "client_id": GOOGLE_CLIENT_ID,
        "client_secret": GOOGLE_CLIENT_SECRET,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token"
    }).encode('utf-8')
    
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST"
    )
    try:
        with urllib.request.urlopen(req) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            new_access_token = res_data.get("access_token")
            if new_access_token:
                USER_TOKENS[user_id]["access_token"] = new_access_token
                return new_access_token
    except Exception as e:
        print(f"[ERROR] Token refresh failed for user {user_id}: {e}")
    return None

def make_gmail_api_call(user_id, url, method="GET", headers=None, data=None):
    """Executes an authorized HTTP request to Google Gmail API for user_id."""
    user_data = USER_TOKENS.get(user_id)
    if not user_data:
        return 401, json.dumps({"error": "User token context missing"}), "No token context"
        
    access_token = user_data.get("access_token")
    if not access_token:
        return 401, json.dumps({"error": "Missing access token"}), "No access token"
        
    if headers is None:
        headers = {}
    headers["Authorization"] = f"Bearer {access_token}"
    
    req_data = None
    if data is not None:
        if isinstance(data, dict):
            req_data = json.dumps(data).encode('utf-8')
            headers['Content-Type'] = 'application/json'
        elif isinstance(data, str):
            req_data = data.encode('utf-8')
        else:
            req_data = data
            
    req = urllib.request.Request(url, data=req_data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as response:
            return response.status, response.read().decode('utf-8'), None
    except urllib.error.HTTPError as e:
        err_body = ""
        try:
            err_body = e.read().decode('utf-8')
        except Exception:
            pass
            
        # Try refreshing token if unauthorized (401)
        if e.code == 401:
            new_token = refresh_user_access_token(user_id)
            if new_token:
                headers["Authorization"] = f"Bearer {new_token}"
                retry_req = urllib.request.Request(url, data=req_data, headers=headers, method=method)
                try:
                    with urllib.request.urlopen(retry_req) as response:
                        return response.status, response.read().decode('utf-8'), None
                except urllib.error.HTTPError as retry_e:
                    try:
                        err_body = retry_e.read().decode('utf-8')
                    except Exception:
                        pass
                    return retry_e.code, err_body, str(retry_e)
        return e.code, err_body, str(e)
    except Exception as e:
        return 500, json.dumps({"error": str(e)}), str(e)

def get_mock_emails(user_email="demo@gmail.com"):
    """Returns simulated email items for local testing."""
    return [
        {
            "id": "mock_msg_1",
            "threadId": "mock_thread_1",
            "messageId": "<mock_1@example.com>",
            "subject": "Partnership proposal for ReplyAI integration",
            "from": "Sarah Jenkins <sarah.j@techventures.io>",
            "snippet": "Hi there, I saw your native reply assistant project and loved the interface. We would love to discuss a partnership to integrate it with our platform...",
            "body": "Hi there,\n\nI saw your native reply assistant project and loved the interface. We at TechVentures would love to discuss a partnership to integrate your ReplyAI engine with our customer service platform.\n\nAre you available for a quick 15-minute sync this Thursday at 2:00 PM EST?\n\nBest regards,\nSarah Jenkins\nManaging Partner, TechVentures",
            "date": "Fri, 14 Aug 2026 10:15:30 -0400",
            "unread": True
        },
        {
            "id": "mock_msg_2",
            "threadId": "mock_thread_2",
            "messageId": "<mock_2@example.com>",
            "subject": "Urgent bug report: local connection failing",
            "from": "Alex Rivera <alex.rivera@devmail.net>",
            "snippet": "Hey team, I'm trying to run app.py locally but keep receiving connection errors. Could you guide me on how to configure the Google Client ID?",
            "body": "Hey team,\n\nI'm trying to run app.py locally but need help configuring Google OAuth credentials.\n\nCould you guide me on how to set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET?\n\nThanks,\nAlex",
            "date": "Fri, 14 Aug 2026 09:30:12 -0400",
            "unread": True
        },
        {
            "id": "mock_msg_3",
            "threadId": "mock_thread_3",
            "messageId": "<mock_3@example.com>",
            "subject": "Feedback on the new AI email reply generator",
            "from": "David Miller <david.miller@gmail.com>",
            "snippet": "Hi! The UI looks incredibly clean and the model replies are extremely context-aware. I did notice that if I generate a professional response...",
            "body": "Hi!\n\nThe UI looks incredibly clean and the model replies are extremely context-aware. I did notice that if I generate a professional response, it sometimes adds some boilerplate lines at the end. Otherwise, it is an amazing tool!\n\nKeep up the great work.\n\nBest,\nDavid",
            "date": "Thu, 13 Aug 2026 18:42:05 -0400",
            "unread": False
        }
    ]

# --------------------------------------------------------------------------
# STATIC ROUTING
# --------------------------------------------------------------------------

@app.route("/")
def index():
    return send_from_directory(".", "index.html")

@app.route("/simulated_login.html")
def simulated_login_page():
    return send_from_directory(".", "simulated_login.html")

# --------------------------------------------------------------------------
# AUTHENTICATION ROUTES (Google OAuth 2.0 & Session Management)
# --------------------------------------------------------------------------

@app.route("/api/auth/status", methods=["GET"])
def auth_status():
    """Returns user's current authentication status without exposing tokens."""
    user_id = session.get("user_id")
    if user_id and user_id in USER_TOKENS:
        user_info = USER_TOKENS[user_id]
        return jsonify({
            "authenticated": True,
            "email": user_info.get("email", ""),
            "name": user_info.get("name", ""),
            "is_mock": user_info.get("is_mock", False),
            "google_client_id": GOOGLE_CLIENT_ID
        })
    return jsonify({
        "authenticated": False,
        "email": "",
        "name": "",
        "is_mock": False,
        "google_client_id": GOOGLE_CLIENT_ID
    })

@app.route("/auth/google", methods=["GET"])
def auth_google():
    """Initiates Google OAuth 2.0 Authorization Flow using application Client ID."""
    if not GOOGLE_CLIENT_ID:
        # Redirect to index with error query if credentials not configured
        return redirect("/?error=" + urllib.parse.quote("GOOGLE_CLIENT_ID not configured on server. Use Demo Mode or configure .env."))
        
    state = secrets.token_urlsafe(16)
    session["oauth_state"] = state
    
    redirect_uri = request.host_url.rstrip('/') + "/oauth2callback"
    scopes = [
        "openid",
        "email",
        "profile",
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.compose"
    ]
    
    auth_url = (
        "https://accounts.google.com/o/oauth2/v2/auth?" +
        urllib.parse.urlencode({
            "client_id": GOOGLE_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": " ".join(scopes),
            "access_type": "offline",
            "prompt": "consent",
            "state": state
        })
    )
    return redirect(auth_url)

@app.route("/oauth2callback", methods=["GET"])
def oauth2callback():
    """Handles OAuth 2.0 Callback from Google, exchanges code for tokens, establishes user session."""
    code = request.args.get("code")
    state = request.args.get("state")
    saved_state = session.get("oauth_state")
    
    if not code or not state or state != saved_state:
        return "<h3 style='color:red;'>OAuth Error: Invalid state parameter or authorization code.</h3><a href='/'>Return to App</a>", 400
        
    try:
        redirect_uri = request.host_url.rstrip('/') + "/oauth2callback"
        token_url = "https://oauth2.googleapis.com/token"
        
        token_payload = urllib.parse.urlencode({
            "code": code,
            "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code"
        }).encode('utf-8')
        
        req = urllib.request.Request(
            token_url,
            data=token_payload,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            method="POST"
        )
        
        with urllib.request.urlopen(req) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            
        access_token = res_data.get("access_token")
        refresh_token = res_data.get("refresh_token", "")
        
        if not access_token:
            raise Exception("Google token endpoint did not return an access token.")
            
        # Retrieve user profile from Google
        userinfo_url = "https://www.googleapis.com/oauth2/v3/userinfo"
        u_req = urllib.request.Request(userinfo_url, headers={"Authorization": f"Bearer {access_token}"})
        with urllib.request.urlopen(u_req) as u_res:
            user_data = json.loads(u_res.read().decode('utf-8'))
            
        sub = user_data.get("sub")
        email = user_data.get("email", "")
        name = user_data.get("name", "")
        
        if not sub:
            raise Exception("Failed to retrieve stable Google account sub identifier.")
            
        # Establish isolated user session & server-side token record
        session["user_id"] = sub
        USER_TOKENS[sub] = {
            "access_token": access_token,
            "refresh_token": refresh_token or USER_TOKENS.get(sub, {}).get("refresh_token", ""),
            "email": email,
            "name": name,
            "is_mock": False
        }
        
        return redirect("/")
        
    except Exception as e:
        print(f"[ERROR] OAuth Callback Exception: {e}")
        return f"<h3 style='color:red;'>Authentication Failed</h3><p>{str(e)}</p><a href='/'>Return to ReplyAI</a>", 500

@app.route("/api/auth/simulated", methods=["POST"])
def auth_simulated():
    """Sets up a simulated local demo session for testing without Google Cloud Client IDs."""
    data = request.get_json() or {}
    email = data.get("email", "demo@gmail.com").strip()
    
    mock_id = f"mock_{hash(email)}"
    session["user_id"] = mock_id
    USER_TOKENS[mock_id] = {
        "access_token": "mock_access_token",
        "refresh_token": "mock_refresh_token",
        "email": email,
        "name": email.split("@")[0].capitalize(),
        "is_mock": True
    }
    return jsonify({"success": True, "email": email})

@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    """Logs out user, destroys session, and removes server-stored tokens."""
    user_id = session.get("user_id")
    if user_id in USER_TOKENS:
        del USER_TOKENS[user_id]
    session.clear()
    return jsonify({"success": True})

# --------------------------------------------------------------------------
# PROTECTED API ENDPOINTS (Require active authenticated session)
# --------------------------------------------------------------------------

@app.route("/api/emails", methods=["GET"])
def get_emails():
    """Fetches user's Gmail emails using server-side per-user access token."""
    user_id = session.get("user_id")
    if not user_id or user_id not in USER_TOKENS:
        return jsonify({"error": "Unauthorized. Please log in with Google."}), 401
        
    user_info = USER_TOKENS[user_id]
    
    # Return mock emails if in simulated mode
    if user_info.get("is_mock"):
        return jsonify({
            "emailAddress": user_info.get("email"),
            "messages": get_mock_emails(user_info.get("email"))
        })
        
    # Fetch real user Gmail messages
    profile_url = "https://gmail.googleapis.com/gmail/v1/users/me/profile"
    status, res_body, err = make_gmail_api_call(user_id, profile_url)
    
    if status != 200:
        if "accessNotConfigured" in res_body or "SERVICE_DISABLED" in res_body:
            return jsonify({
                "error": f"Gmail API is disabled in your Google Cloud Project. Enable it here: https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project={GOOGLE_CLIENT_ID.split('-')[0] if '-' in GOOGLE_CLIENT_ID else ''}"
            }), 403
        return jsonify({"error": f"Failed to fetch profile: {res_body}"}), status
        
    profile_data = json.loads(res_body)
    email_address = profile_data.get("emailAddress", user_info.get("email"))
    
    # List message IDs
    messages_url = "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=15"
    status, res_body, err = make_gmail_api_call(user_id, messages_url)
    
    if status != 200:
        return jsonify({"error": f"Failed to fetch messages list: {res_body}"}), status
        
    messages_summary = json.loads(res_body).get("messages", [])
    emails_list = []
    
    def base64url_decode(data):
        rem = len(data) % 4
        if rem > 0:
            data += '=' * (4 - rem)
        return base64.urlsafe_b64decode(data).decode('utf-8', errors='ignore')

    def parse_body_parts(payload):
        body = ""
        if "parts" in payload:
            for part in payload["parts"]:
                body += parse_body_parts(part)
        else:
            mime_type = payload.get("mimeType", "")
            body_data = payload.get("body", {}).get("data", "")
            if body_data and (mime_type == "text/plain" or mime_type == "text/html"):
                try:
                    body += base64url_decode(body_data)
                except Exception:
                    pass
        return body

    for msg_summary in messages_summary:
        msg_id = msg_summary.get("id")
        detail_url = f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{msg_id}?format=full"
        
        d_status, d_body, d_err = make_gmail_api_call(user_id, detail_url)
        if d_status != 200:
            continue
            
        msg_data = json.loads(d_body)
        msg_payload = msg_data.get("payload", {})
        msg_headers = msg_payload.get("headers", [])
        
        subject = "(No Subject)"
        from_sender = "Unknown Sender"
        date_str = ""
        message_id_header = ""
        
        for h in msg_headers:
            name = h.get("name", "").lower()
            val = h.get("value", "")
            if name == "subject":
                subject = val
            elif name == "from":
                from_sender = val
            elif name == "date":
                date_str = val
            elif name == "message-id":
                message_id_header = val
                
        snippet = msg_data.get("snippet", "")
        body = parse_body_parts(msg_payload)
        if not body:
            body = snippet
            
        unread = "UNREAD" in msg_data.get("labelIds", [])
        
        emails_list.append({
            "id": msg_id,
            "threadId": msg_data.get("threadId"),
            "messageId": message_id_header,
            "subject": subject,
            "from": from_sender,
            "snippet": snippet,
            "body": body,
            "date": date_str,
            "unread": unread
        })
        
    return jsonify({
        "emailAddress": email_address,
        "messages": emails_list
    })

@app.route("/api/generate-reply", methods=["POST"])
def generate_reply():
    """Generates email reply using Gemini AI server-side API call."""
    user_id = session.get("user_id")
    if not user_id or user_id not in USER_TOKENS:
        return jsonify({"error": "Unauthorized. Log in to generate replies."}), 401
        
    data = request.get_json() or {}
    email_content = data.get("email", "").strip()
    tone = data.get("tone", "Professional")
    length = data.get("length", "Short")
    language = data.get("language", "English")
    instructions = data.get("instructions", "None")
    client_api_key = data.get("apiKey", "").strip()
    model = data.get("model", "gemini-1.5-flash")
    
    # Use server-side Gemini key if configured, otherwise fallback to provided key
    api_key = GEMINI_API_KEY or client_api_key
    if not api_key:
        return jsonify({"error": "Gemini API Key missing. Set GEMINI_API_KEY on server or configure in Settings."}), 400
        
    prompt = f"""You are an expert professional email writer.

Write a reply and suggest subject lines based on:

Received Email:
{email_content}

Tone:
{tone}

Length:
{length}

Language:
{language}

Extra Instructions:
{instructions}

Rules:
- Be grammatically correct.
- Keep the requested tone.
- Do not invent facts.
- Be concise unless detailed is selected.
- Format as a real email.
- Include greeting and closing.
- Do not explain your reasoning.
- Output the reply in the requested language ({language}).

Output format:
You MUST output the result in this exact structure with these exact delimiters:
===SUBJECTS===
[Generate 3 distinct, context-matching email subject lines in {language}, one per line]
===REPLY===
[The email reply body in {language}]"""

    target_model = model
    if "pro" in target_model.lower():
        target_model = "gemini-pro-latest"
    else:
        target_model = "gemini-flash-latest"

    def try_call_gemini(m_name):
        u = f"https://generativelanguage.googleapis.com/v1beta/models/{m_name}:generateContent?key={api_key}"
        p = json.dumps({
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.7}
        }).encode('utf-8')
        r = urllib.request.Request(u, data=p, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(r) as resp:
            return json.loads(resp.read().decode('utf-8'))

    try:
        try:
            res_data = try_call_gemini(target_model)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                # Automatic fallback to latest flash model if target_model is 404
                res_data = try_call_gemini("gemini-flash-latest")
            else:
                raise e

        if res_data.get("candidates") and res_data["candidates"][0].get("content"):
            parts = res_data["candidates"][0]["content"].get("parts", [])
            reply_text = parts[0].get("text", "").strip() if parts else ""
            return jsonify({"reply": reply_text})
        else:
            return jsonify({"error": "Empty or blocked response from Gemini API."}), 500
            
    except urllib.error.HTTPError as e:
        err_msg = e.read().decode('utf-8')
        return jsonify({"error": f"Gemini API Error ({e.code}): {err_msg}"}), e.code
    except Exception as e:
        return jsonify({"error": f"Failed to connect to Gemini API: {str(e)}"}), 500

@app.route("/api/gmail/draft", methods=["POST"])
def create_draft():
    """Saves generated reply as a draft in the user's Gmail."""
    user_id = session.get("user_id")
    if not user_id or user_id not in USER_TOKENS:
        return jsonify({"error": "Unauthorized"}), 401
        
    user_info = USER_TOKENS[user_id]
    if user_info.get("is_mock"):
        return jsonify({"success": True, "mock": True})
        
    data = request.get_json() or {}
    to_field = data.get("to")
    subject_field = data.get("subject")
    body_field = data.get("body")
    in_reply_to = data.get("messageId")
    
    if not to_field or not subject_field or not body_field:
        return jsonify({"error": "Missing required fields (to, subject, body)"}), 400
        
    from email.mime.text import MIMEText
    mime_msg = MIMEText(body_field, 'plain', 'utf-8')
    mime_msg['To'] = to_field
    mime_msg['From'] = user_info.get("email", "")
    mime_msg['Subject'] = subject_field
    
    if in_reply_to:
        mime_msg['In-Reply-To'] = in_reply_to
        mime_msg['References'] = in_reply_to

    raw_bytes = mime_msg.as_bytes()
    raw_base64 = base64.urlsafe_b64encode(raw_bytes).decode('utf-8')

    draft_payload = {
        "message": {
            "raw": raw_base64
        }
    }

    draft_url = "https://gmail.googleapis.com/gmail/v1/users/me/drafts"
    status, res_body, err = make_gmail_api_call(user_id, draft_url, method="POST", data=draft_payload)
    
    if status != 200:
        return jsonify({"error": f"Failed to save draft: {res_body}"}), status
        
    return jsonify({"success": True})

# --------------------------------------------------------------------------
# MAIN ENTRYPOINT
# --------------------------------------------------------------------------

if __name__ == "__main__":
    print(f"ReplyAI Flask Backend running on http://localhost:{PORT}")
    app.run(host="0.0.0.0", port=PORT, debug=True)

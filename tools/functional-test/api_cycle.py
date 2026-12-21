"""Account sintetici e richieste dirette: solo Supabase su loopback."""
import datetime as dt
import json
import os
import subprocess
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(os.environ.get("ESCO_QA_OUTPUT", ROOT / "tools/functional-test/api-cycle.local.json"))
raw = subprocess.check_output(["npm.cmd" if os.name == "nt" else "npm", "exec", "--yes", "--package=supabase@3.1.0", "--", "supabase", "status", "--workdir", str(ROOT / "tools/functional-test"), "-o", "json"], text=True)
config = json.loads(raw[raw.index("{"):])
base = config["API_URL"]
assert base in ("http://127.0.0.1:54321", "http://localhost:54321"), "Remote forbidden"
key = config["ANON_KEY"]
results = []

def call(path, token=None, body=None, method=None):
    endpoint = base + ("/functions/v1/password-guard" if path == "/password-guard" else path)
    req = urllib.request.Request(endpoint, data=json.dumps(body).encode() if body is not None else None,
        headers={"apikey": key, "Authorization": "Bearer " + (token or key), "Content-Type": "application/json", "Prefer": "return=representation"}, method=method or ("POST" if body is not None else "GET"))
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            data = response.read()
            return response.status, json.loads(data) if data else None
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read())

def check(name, condition, evidence=None):
    results.append({"test": name, "passed": bool(condition), "evidence": evidence})
    OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(name, bool(condition), flush=True)
    if not condition:
        raise RuntimeError(name)

def rpc(name, token, args):
    status, data = call("/rest/v1/rpc/" + name, token, args)
    if status >= 300:
        raise RuntimeError(f"{name}: {status} {data}")
    return data

def local_sql(statement):
    return subprocess.run(["docker", "exec", "supabase_db_functional-test", "psql", "-U", "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", statement], check=True, capture_output=True, text=True).stdout.strip()

stamp = uuid.uuid4().hex[:10]
users = []
for role in ["organizer", "participant", "capacity-probe"]:
    email = f"qa-{role}-{stamp}@example.invalid"
    payload = {"email": email, "password": "Synthetic-QA-Only-2030!", "data": {"display_name": "QA " + role, "province_code": "RM", "municipality_name": "Roma", "age_band": "25_34", "adult_confirmed": True, "privacy_accepted": True, "terms_accepted": True}}
    if role == "organizer":
        check("direct signup denied", call("/auth/v1/signup",body=payload)[0] >= 400)
        check("direct signup leaves no account", local_sql(f"SELECT count(*) FROM auth.users WHERE email='{email}'") == "0")
        check("leaked signup denied", call("/password-guard",body={**payload,"action":"signup","password":"password123456"}) == (422,{"code":"leaked"}))
        check("session required for update", call("/password-guard",body={"action":"update","password":uuid.uuid4().hex})[0] == 401)
    status, data = call("/password-guard", body={**payload, "action":"signup"})
    check("signup " + role, status == 200 and data == {"code":"ok"}, {"status": status})
    digest = local_sql(f"SELECT confirmation_token FROM auth.users WHERE email='{email}'")
    status, data = call("/auth/v1/verify", body={"token_hash": digest, "type": "email"})
    check("email confirmation API " + role, status == 200 and bool(data.get("access_token")))
    check("no approval in user or identities " + role, "_esco_password_ticket" not in json.dumps(data))
    token = data["access_token"]
    users.append((data["user"]["id"], token))
    rpc("save_fisher_profile", token, {"p_display_name": "QA " + role, "p_province_code": "RM", "p_municipality_name": "Roma", "p_generic_zone": "Zona sintetica", "p_age_band": "25_34", "p_bio": "Solo test locale", "p_water_type": "both", "p_skill_level": "intermediate", "p_travel_radius_km": 25, "p_technique_ids": [1], "p_availability_slot_ids": [1]})
    check("onboarding " + role, True)
(org, ot), (part, pt), (probe, probe_token) = users
email = f"qa-capacity-probe-{stamp}@example.invalid"
def login_with(password):
    return call("/auth/v1/token?grant_type=password",body={"email":email,"password":password})
def guarded_change(token, password):
    return call("/password-guard", token, {"action":"update","password":password})
for token in [None, probe_token]:
    check("approval RPC private", call("/rest/v1/rpc/issue_password_approval",token,{"p_user_id":probe,"p_email":None})[0] in (401,403,404))
candidate = uuid.uuid4().hex
check("forged metadata rejected",call("/auth/v1/user",probe_token,{"password":candidate,"data":{"_esco_password_ticket":str(uuid.uuid4())}},"PUT")[0]>=400)
check("denied change rolled back",login_with(candidate)[0] == 400)
check("leaked update denied",guarded_change(probe_token,"password123456") == (422,{"code":"leaked"}))
check("old password still usable",login_with(payload["password"])[0] == 200)
check("guarded update",guarded_change(probe_token,candidate) == (200,{"code":"ok"}))
check("old password retired",login_with(payload["password"])[0] == 400)
check("login after update",login_with(candidate)[0] == 200)
check("recovery email",call("/auth/v1/recover",body={"email":email})[0] == 200)
recovery = local_sql(f"SELECT recovery_token FROM auth.users WHERE id='{probe}'")
status, recovered = call("/auth/v1/verify",body={"token_hash":recovery,"type":"recovery"})
check("recovery session",status == 200 and bool(recovered.get("access_token")))
recovery_token = recovered["access_token"]
reset = uuid.uuid4().hex
check("direct recovery denied",call("/auth/v1/user",recovery_token,{"password":reset},"PUT")[0] >= 400)
check("leaked reset denied",guarded_change(recovery_token,"password123456") == (422,{"code":"leaked"}))
check("guarded recovery",guarded_change(recovery_token,reset) == (200,{"code":"ok"}))
status, recovered = login_with(reset)
check("login after recovery",status == 200 and recovered["user"]["id"] == probe)
probe_token = recovered["access_token"]
now = dt.datetime.now(dt.timezone.utc)

def trip(mixed=False):
    status, data = call("/rest/v1/fishing_trips", ot, {"organizer_user_id": org, "title": "Uscita sintetica QA", "technique_id": 2 if mixed else 1, "extra_technique_ids": [1] if mixed else [], "water_type": "sea", "starts_at": (now + dt.timedelta(days=2)).isoformat(), "ends_at": (now + dt.timedelta(days=2, hours=4)).isoformat(), "province_code": "RM", "public_zone": "Zona test", "max_participants": 2, "recommended_level": "any", "description": "Solo collaudo isolato", "trip_type": "protected", "status": "open"})
    check("create trip", status == 201)
    return data[0]["id"]

def community(action, token, trip_id=None, target=None, text=None):
    return rpc("community_action", token, {"p_action": action, "p_trip": trip_id, "p_target": target, "p_text": text})

def denied_action(action, token, trip_id=None, text=None):
    return call("/rest/v1/rpc/community_action", token, {"p_action": action, "p_trip": trip_id, "p_text": text})[0] in (400,401,403)

prefs = community("preferences",pt,target=org)
check("preferences scoped to viewer",prefs["displayName"]=="QA participant" and prefs["techniqueIds"]==[1] and "bio" not in prefs)
check("alerts off by default", not community("alerts", pt))
check("opt in", community("alerts", pt, text="on"))
tid = trip(mixed=True)
mixed_rows = [t for t in rpc("search_fishing_trips", pt, {"p_technique_id": 1}) if t["id"] == tid]
check("secondary technique filter", len(mixed_rows) == 1 and mixed_rows[0]["technique_name"] == "Spinning, Surfcasting")
check("one matching alert", local_sql(f"select count(*) from notifications where user_id='{part}' and notification_type='trip_match'") == "1")
check("no unsolicited alert", local_sql(f"select count(*) from notifications where user_id='{probe}' and notification_type='trip_match'") == "0")
check("organizer profile", community("profile",pt,tid,org)["level"]=="intermediate")
check("anonymous denied",denied_action("alerts",None))
check("reports restricted",denied_action("reports",pt))
check("report",community("report",pt,tid,org,"Segnalazione di prova"))
report_trip = {"p_action":"trip", "p_trip":tid, "p_reason":"Uscita di prova"}
check("trip report separate from user", rpc("content_safety",pt,report_trip))
check("duplicate report suppressed", rpc("content_safety",pt,report_trip) is False)
check("own trip report denied", call("/rest/v1/rpc/content_safety",ot,report_trip)[0]==403)
check("report listing private", call("/rest/v1/rpc/content_safety",pt,{"p_action":"list"})[0]==403)
check("anonymous deletion denied", call("/rest/v1/rpc/account_deletion",None,{"p_action":"request"})[0] in (401,403))
def deletion(token, action, request=None):
    return rpc("account_deletion",token,{"p_action":action,"p_request":request})
first = deletion(pt,"request")
check("request persists once", first==deletion(pt,"status")==deletion(pt,"request"))
check("only owner can withdraw", deletion(ot,"withdraw",first["id"]) is None and deletion(pt,"status")==first)
check("pending queue admin only",call("/rest/v1/rpc/account_deletion",pt,{"p_action":"pending"})[0]==403)
check("withdrawal confirmed", deletion(pt,"withdraw",first["id"]) is None)
second = deletion(pt,"request")
check("stale withdrawal harmless", deletion(pt,"withdraw",first["id"])==second and first!=second)
check("blocked",community("block",pt,tid,org) and community("blocks",pt)[0]["id"]==org)
check("blocked discovery",all(t["id"]!=tid for t in rpc("search_fishing_trips",pt,{})))
check("blocked contact",call("/rest/v1/rpc/request_trip_participation",pt,{"p_trip_id":tid})[0]==403)
check("unblocked",community("unblock",pt,target=org))
status, data = call("/rest/v1/trip_private_details", ot, {"trip_id": tid, "meeting_point_text": "Incontro sintetico", "exact_lat": 41.9, "exact_lon": 12.5})
check("save private details", status == 201)
private_path = "/rest/v1/trip_private_details?select=trip_id&trip_id=eq." + tid
check("private denied before request", call(private_path, pt)[1] == [])
status, data = call("/rest/v1/rpc/search_fishing_trips", pt, {"p_limit": 50})
check("discovery", status == 200 and any(t["id"] == tid for t in data))
request = rpc("request_trip_participation", pt, {"p_trip_id": tid, "p_request_message": "Messaggio sintetico"})[0]
check("batch summaries",community("summaries",ot)[0]["pending"]==1)
check("request", request["participation_status"] == "requested")
rpc("decide_trip_participation", ot, {"p_participant_id": request["participant_id"], "p_decision": "accepted"})
check("accepted cannot read private", call(private_path, pt)[1] == [])
check("capacity exhausted", rpc("get_public_fishing_trip", pt, {"p_trip_id": tid})[0]["available_places"] == 0)
check("chat denied before confirmation",denied_action("chat",pt,tid))
rpc("confirm_fishing_trip", ot, {"p_trip_id": tid})
check("group chat",community("send",ot,tid,text="Ciao")[0]["mine"] and community("chat",pt,tid)[0]["body"]=="Ciao")
check("outside chat denied",denied_action("chat",probe_token,tid))
message_id = community("chat",pt,tid)[0]["id"]
report_msg = {**report_trip,"p_action":"message","p_message":message_id}
for actor in (ot,probe_token):
    check("own or inaccessible message denied",call("/rest/v1/rpc/content_safety",actor,report_msg)[0]==403)
check("message report",rpc("content_safety",pt,report_msg))
check("empty message denied",denied_action("send",pt,tid,"  "))
check("long message denied",denied_action("send",pt,tid,"a"*501))
community("block",pt,tid,org)
check("chat respects block",community("chat",pt,tid)==[])
check("blocked message inaccessible",call("/rest/v1/rpc/content_safety",pt,report_msg)[0]==403)
community("unblock",pt,target=org)
local_sql(f"insert into public.user_roles(user_id,role) values('{probe}','admin')")
try:
    tickets = [r for r in rpc("content_safety",probe_token,{"p_action":"list"}) if r["trip_id"]==tid]
    check("distinct moderation targets",sorted(r["kind"] for r in tickets)==["message","trip","user"])
    msg = next(r for r in tickets if r["kind"]=="message")
    check("only reported message available",msg["body"]=="Ciao" and all(not r["body"] for r in tickets if r!=msg))
    remove = {"p_action":"remove","p_report":msg["id"]}
    check("removal admin only",call("/rest/v1/rpc/content_safety",pt,remove)[0]==403)
    remaining = rpc("content_safety",probe_token,remove)
    check("removed from chat and queue",community("chat",pt,tid)==[] and msg not in remaining)
finally:
    local_sql(f"delete from public.user_roles where user_id='{probe}' and role='admin'")
for i in range(10):
    community("send",pt,tid,text=str(i))
check("chat rate",denied_action("send",pt,tid,"11"))
check("active group readable", len(rpc("list_trip_group_members", pt, {"p_trip_id": tid})) == 2)
check("confirmed can read private", len(call(private_path, pt)[1]) == 1)
check("account isolation", call("/rest/v1/fisher_profiles?select=user_id&user_id=eq." + org, pt)[1] == [])
# Registration is independent from confirmation and restricted to the host.
def registration(key, **params):
    return rpc("manage_trip_registration", ot, {"p_trip_id": key, **params})[0]

def seats(key):
    return rpc("get_public_fishing_trip", pt, {"p_trip_id": key})[0]["available_places"]

def discoverable(key, token):
    return any(row["id"] == key for row in rpc("search_fishing_trips", token, {"p_limit": 100}))

def hide(key, token, hidden):
    rpc("set_my_trip_history_hidden", token, {"p_trip_id": key, "p_hidden": hidden})
    return any(row["trip_id"] == key for row in rpc("list_my_hidden_trip_ids", token, {}))

path = "/rest/v1/rpc/manage_trip_registration"
check("only organizer can reopen", call(path, pt, {"p_trip_id": tid, "p_closed": False})[0] == 403)
check("no bypass via direct update", call("/rest/v1/fishing_trips?id=eq."+tid, ot, {"registration_closed": True}, method="PATCH")[0] == 403)
check("capacity limit", call(path, ot, {"p_trip_id": tid, "p_capacity": 21})[0] >= 400)
registration(tid, p_closed=True, p_capacity=4)
check("closed group has no advertised places", seats(tid) is None and not discoverable(tid,ot) and not discoverable(tid,probe_token))
check("closed group refuses new applicants", call("/rest/v1/rpc/request_trip_participation", probe_token, {"p_trip_id": tid})[0] >= 400)
registration(tid, p_closed=False)
check("confirmed group reopens with two seats", seats(tid)==2)
check("confirmed trip listed for everyone", discoverable(tid, ot) and discoverable(tid, probe_token))
check("chat retained", len(community("chat", pt, tid)) > 0)
new_req = rpc("request_trip_participation", probe_token, {"p_trip_id": tid})[0]
def listing(token):
    return next(row for row in rpc("search_fishing_trips",token,{"p_limit":100}) if row["id"]==tid)
check("discovery counts only reserved places",listing(ot)["participant_count"]==2 and listing(ot)["trip_status"]=="confirmed")
check("only viewer's status returned",listing(probe_token)["my_participation_status"]=="requested" and listing(ot)["my_participation_status"] is None)
check("still needs approval", call(private_path, probe_token)[1]==[] and denied_action("chat",probe_token,tid))
check("confirmed group has pending action", any(v["id"] == tid and v["pending"]==1 for v in community("summaries",ot)))
decision = {"p_participant_id":new_req["participant_id"],"p_decision":"accepted"}
for _ in range(2):
    check("accept once and confirm",rpc("decide_trip_participation",ot,decision)[0]["participation_status"]=="confirmed")
check("new member reflected in discovery",listing(pt)["participant_count"]==3 and listing(pt)["available_places"]==1)
check("new member gets access",len(call(private_path,probe_token)[1])==1 and len(community("chat",probe_token,tid))>0)
for token in [pt,probe_token]:
    messages=call("/rest/v1/notifications?select=id&notification_type=eq.trip_confirmed&trip_id=eq."+tid,token)[1]
    check("one notification per confirmed member",len(messages)==1)
check("cannot drop occupied seats",call(path,ot,{"p_trip_id":tid,"p_capacity":2})[0]>=400 and seats(tid)==1)
registration(tid,p_capacity=3)
check("full after reduction",seats(tid)==0 and not discoverable(tid,ot))
check("cannot hide active trip",call("/rest/v1/rpc/set_my_trip_history_hidden",ot,{"p_trip_id":tid,"p_hidden":True})[0]>=400)
check("cannot delete another inbox item",call("/rest/v1/notifications?id=eq."+messages[0]["id"],pt,method="DELETE")[1]==[])
check("delete own inbox item",len(call("/rest/v1/notifications?id=eq."+messages[0]["id"],probe_token,method="DELETE")[1])==1)
check("removed after reload",call("/rest/v1/notifications?id=eq."+messages[0]["id"],probe_token)[1]==[])

race = trip()
requests = [rpc("request_trip_participation", token, {"p_trip_id": race})[0] for token in [pt, probe_token]]
status, denied = call("/rest/v1/rpc/decide_trip_participation", pt, {"p_participant_id": requests[0]["participant_id"], "p_decision": "accepted"})
check("non-organizer decision denied", status == 403 and denied.get("code") == "42501")
with ThreadPoolExecutor(max_workers=2) as pool:
    decisions = list(pool.map(lambda req: call("/rest/v1/rpc/decide_trip_participation", ot, {"p_participant_id": req["participant_id"], "p_decision": "accepted"}), requests))
check("concurrent last place", sum(status == 200 for status, _ in decisions) == 1, {"statuses": [status for status, _ in decisions]})
check("one reserved place after concurrency", sum(r["participation_status"] == "accepted" for r in rpc("list_trip_participation_requests", ot, {"p_trip_id": race})) == 1)

registration(race,p_capacity=3,p_closed=True)
check("closed trip not listed", not discoverable(race,pt))
registration(race,p_closed=False)
check("open trip listed for organizer too", discoverable(race,ot))
rpc("confirm_fishing_trip",ot,{"p_trip_id":race})
check("confirmation preserves pending request", any(row["participation_status"]=="requested" for row in rpc("list_trip_participation_requests",ot,{"p_trip_id":race})))
check("confirmation keeps remaining seat", seats(race)==1)

# Local outbox only: no Edge Function or push provider is called.
subscription = {"p_endpoint": f"https://fcm.googleapis.com/wp/local-qa-{stamp}", "p_p256dh": "A" * 65, "p_auth_secret": "B" * 24}
rpc("upsert_my_push_subscription", pt, subscription)
notification = rpc("send_test_push_notification", pt, {})
rpc("upsert_my_push_subscription", ot, subscription)
local_sql("BEGIN; SET LOCAL request.jwt.claim.role='service_role'; SELECT count(*) FROM public.claim_push_deliveries(50); COMMIT;")
state = local_sql(f"SELECT status FROM public.push_outbox WHERE notification_id='{notification}'")
check("old account push is never claimed for new device owner", state == "failed")
for action in ["rejected", "cancelled"]:
    other = trip()
    request = rpc("request_trip_participation", pt, {"p_trip_id": other})[0]
    if action == "rejected":
        result = rpc("decide_trip_participation", ot, {"p_participant_id": request["participant_id"], "p_decision": action})
    else:
        result = rpc("cancel_trip_participation", pt, {"p_trip_id": other})
    check(action, result[0]["participation_status"] == action)
    if action == "cancelled":
        status, data = call("/rest/v1/fishing_trips?id=eq." + other, ot,
            {"status": "cancelled", "cancelled_at": now.isoformat(), "cancellation_reason": "Annullamento sintetico"}, method="PATCH")
        check("organizer cancellation", status == 200 and data[0]["status"] == "cancelled")
local_sql(f"UPDATE public.fishing_trips SET starts_at=now()-interval '8 hours', ends_at=now()-interval '4 hours' WHERE id='{tid}'")
check("history persists for host",hide(tid,ot,True) and hide(tid,ot,True))
check("history isolated per member",rpc("list_my_hidden_trip_ids",pt,{})==[])
check("member can archive",hide(tid,pt,True))
check("restore history",not hide(tid,pt,False) and not hide(tid,ot,False))
check("past trip cannot reopen",call(path,ot,{"p_trip_id":tid,"p_closed":False})[0]>=400)
check("ended chat denied",denied_action("chat",pt,tid))
check("daily alert cap", local_sql(f"select count(*) from notifications where user_id='{part}' and notification_type='trip_match'") == "1")
for token in [ot, pt]:
    rpc("submit_trip_feedback", token, {"p_trip_id": tid, "p_trip_happened": True, "p_met_new_fisher": True, "p_would_repeat": True, "p_rating": 5, "p_comment": "Feedback sintetico"})
    check("feedback", True)
def score():
    row=next(row for row in rpc("search_fishing_trips",pt,{"p_limit":100}) if row["id"]==race)
    return row["organizer_stars"], row["organizer_votes"]

check("private feedback excluded",score()==(None,0))
rating={"p_trip_id":tid,"p_trip_happened":True,"p_met_new_fisher":True,"p_would_repeat":True,"p_rating":4}
check("organizer cannot self rate",call("/rest/v1/rpc/submit_rated_trip_feedback",ot,rating)[0]==403)
rpc("submit_rated_trip_feedback",probe_token,rating)
check("only opted-in participant rating counted",score()==(4,1))
check("one vote per participant",call("/rest/v1/rpc/submit_rated_trip_feedback",probe_token,rating)[0]>=400 and score()==(4,1))
check("completed feedback counted", community("profile",pt,tid,org)["reviews"]==2)
check("completed participation counted", community("profile",ot,tid,part)["joined"]==1)
check("admin dashboard denied to member",call("/rest/v1/rpc/get_admin_dashboard",pt,{})[0]==403)
local_sql(f"insert into public.user_roles(user_id,role) values('{org}','admin')")
try:
    dash = rpc("get_admin_dashboard",ot,{"p_limit":200})
    check("pending deletion listed",any(r["id"]==second["id"] and r["userId"]==part for r in deletion(ot,"pending")))
    check("withdrawn request cannot disable",call("/rest/v1/rpc/account_deletion",ot,{"p_action":"disable","p_request":first["id"]})[0]==403)
    control = dash["control"]
    check("eight weeks and real users",len(control["weekly"])==8 and control["weekly"][-1]["registered"]==dash["metrics"]["registered_users"])
    check("weekly activities and member drill-down",org in control["active_ids"] and control["weekly"][-1]["active"]>=3)
    check("weekly counts",control["completed"]>=1 and control["published"]>=4 and control["requests"]>=6)
    check("worker health reflects disabled QA schedule",not control["health"]["push"]["enabled"] and not control["health"]["email"]["enabled"])
finally:
    local_sql(f"delete from public.user_roles where user_id='{org}' and role='admin'")
status, data = call("/auth/v1/logout?scope=local", pt, {})
check("logout participant", status == 204)
status, data = call("/auth/v1/token?grant_type=password", body={"email": f"qa-participant-{stamp}@example.invalid", "password": "Synthetic-QA-Only-2030!"})
check("login after account switch", status == 200 and data["user"]["id"] == part)
pt = data["access_token"]
local_sql(f"insert into public.user_roles(user_id,role) values('{org}','admin')")
try:
    check("disable for deletion",deletion(ot,"disable",second["id"]))
    check("disabled cannot withdraw",call("/rest/v1/rpc/account_deletion",pt,{"p_action":"withdraw","p_request":second["id"]})[0]==403)
finally:
    local_sql(f"delete from public.user_roles where user_id='{org}' and role='admin'")
check("disabled private access revoked", call(private_path, pt)[1] == [])
status, data = call("/rest/v1/rpc/list_trip_group_members", pt, {"p_trip_id": tid})
check("disabled group access revoked", status == 403 and data.get("code") == "42501", {"status": status, "code": data.get("code") if isinstance(data, dict) else None})

check("disabled community denied",denied_action("alerts",pt))

# Exercise the service-only database cleanup, then restore the synthetic fixtures.
cleanup = local_sql(f"""BEGIN;
  INSERT INTO public.user_roles(user_id,role) VALUES('{org}','admin');
  SELECT * FROM public.admin_delete_disabled_user('{org}','{part}','Prova locale','ELIMINA UTENTE');
  SELECT NOT EXISTS (SELECT FROM auth.users WHERE id='{part}')
    AND NOT EXISTS (SELECT FROM public.app_users WHERE id='{part}')
    AND NOT EXISTS (SELECT FROM community.deletion_requests WHERE user_id='{part}')
    AND NOT EXISTS (SELECT FROM community.messages WHERE author_id='{part}')
    AND NOT EXISTS (SELECT FROM community.reports WHERE owner_id='{part}')
    AND NOT EXISTS (SELECT FROM public.trip_participants WHERE user_id='{part}');
  ROLLBACK;""")
check("account deletion clears personal data and queue", cleanup.splitlines()[-2]=="t")

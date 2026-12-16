import assert from "node:assert/strict";
import test from "node:test";
import { buildPushContent, SUPPORTED_PUSH_EVENTS } from "./push-content.js";

test("copre inviti, flusso uscite e prova push", () => {
  assert.ok(SUPPORTED_PUSH_EVENTS.includes("trip_invitation_sent"));
  assert.ok(SUPPORTED_PUSH_EVENTS.includes("push_test"));
  assert.ok(SUPPORTED_PUSH_EVENTS.includes("trip_private_details_updated"));
  assert.ok(SUPPORTED_PUSH_EVENTS.includes("trip_hidden_by_admin"));
  assert.ok(SUPPORTED_PUSH_EVENTS.includes("trip_restored_by_admin"));
});

test("l’invito apre la scheda senza dati privati nel payload", () => {
  const content = buildPushContent({
    delivery_id: "delivery-1",
    notification_type: "trip_invitation_sent",
    trip_id: "trip-1",
    trip_title: "Spinning al porto",
    actor_name: "Ada",
  });
  assert.equal(content.url, "/u/trip-1");
  assert.match(content.body, /Ada/);
  assert.doesNotMatch(JSON.stringify(content), /coordinate|latitude|longitude|private_notes/i);
});

test("il test push apre le notifiche", () => {
  const content = buildPushContent({
    delivery_id: "delivery-2",
    notification_type: "push_test",
    trip_id: null,
  });
  assert.equal(content.url, "/notifiche");
});

test("i link prima della conferma usano i dati pubblici, la conferma apre i dettagli", () => {
  for (const notification_type of ["participation_accepted", "trip_updated", "trip_confirmed"]) {
    const content = buildPushContent({ delivery_id: "delivery-3", notification_type, trip_id: "trip-1" });
    assert.equal(content.url, notification_type === "trip_confirmed" ? "/uscite/trip-1" : "/u/trip-1");
  }
});

test("gli avvisi per affinità aprono la scheda senza rivelare la zona sul telefono", () => {
  const copy = buildPushContent({ notification_type: "trip_match", trip_id: "abc", trip_title: "Zona di test" });
  assert.equal(copy.url, "/u/abc");
  assert.doesNotMatch(copy.body, /Zona di test/);
});

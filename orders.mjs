// lib/menu.ts
var dishes = [
  { name: "Cappuccino", detail: "Espresso, steamed milk and a cap of foam", price: 220, group: "Coffee" },
  { name: "Espresso", detail: "A short, concentrated shot", price: 150, group: "Coffee" },
  { name: "Americano", detail: "Espresso and hot water", price: 180, group: "Coffee" },
  { name: "Cortado", detail: "Equal parts espresso and warm milk", price: 200, group: "Coffee" },
  { name: "Mocha", detail: "Espresso, chocolate and milk", price: 260, group: "Coffee" },
  { name: "Vietnamese Iced Coffee", detail: "Strong coffee over ice with condensed milk", price: 280, group: "Coffee" },
  { name: "Spanish Latte", detail: "Espresso, milk and sweet condensed milk", price: 280, group: "Coffee" },
  { name: "Caramel Sea Salt Latte", detail: "Caramel, a pinch of sea salt and espresso", price: 300, group: "Coffee" },
  { name: "Strawberry Matcha", detail: "Strawberry, milk and whisked matcha over ice", price: 320, group: "Iced" },
  { name: "Iced Latte", detail: "Cold milk and espresso over ice", price: 240, group: "Iced" },
  { name: "Cold Brew", detail: "Slow-steeped coffee, served chilled", price: 260, group: "Iced" },
  { name: "Ginger Lemon Cold Brew", detail: "Cold brew, fresh ginger and lemon", price: 300, group: "Iced" },
  { name: "Sabr Sausage Croissant", detail: "Chicken sausage, jalape\xF1os, mustard and cheddar", price: 280, meat: true, group: "Bakery" },
  { name: "Veggie Delight", detail: "Bagel with rocket, cherry tomato, sun-dried tomato, balsamic, bocconcini and basil", price: 300, group: "Bagels" },
  { name: "Salami Ishq", detail: "Bagel with garlic cream cheese, chicken salami, caramelised onions, kale and chilli oil", price: 350, meat: true, group: "Bagels" },
  { name: "Mushroom Cutcut", detail: "Ciabatta with mushroom patty, caramelised onions, b\xE9chamel, chilli oil and cheddar", price: 350, group: "Sandwiches" },
  { name: "Crispy Fried Chicken", detail: "Focaccia, piri piri fried chicken, tomato garlic cream, cheddar and arugula", price: 300, full: 500, meat: true, group: "Sandwiches" },
  { name: "Katsu Paneer", detail: "Focaccia, katsu paneer, teriyaki, cheddar and coleslaw", price: 250, full: 450, group: "Sandwiches" },
  { name: "Butter Better Chicken", detail: "Milk loaf with lemon butter, cheddar, grilled chicken, rocket and balsamic glaze", price: 520, meat: true, group: "Sandwiches" },
  { name: "Cold Coleslaw Sando", detail: "Milk loaf, coleslaw, sriracha and butter", price: 220, group: "Sandwiches" },
  { name: "Egg Ghee Roast", detail: "Milk loaf, ghee roast eggs, crispy curry leaves and podi aioli", price: 250, meat: true, group: "Sandwiches" }
];
var options = dishes.flatMap((d, i) => [false, ...d.full ? [true] : []].map((full) => ({
  ...d,
  key: String(i) + (full ? "f" : ""),
  price: full ? d.full : d.price,
  name: d.name + (d.full ? full ? " \xB7 Full" : " \xB7 Half" : "")
})));
var lines = (basket2) => options.filter((o) => basket2[o.key] > 0);
var total = (basket2) => lines(basket2).reduce((s, o) => s + o.price * basket2[o.key], 0);

// <stdin>
import { z } from "zod";
var basket = z.record(z.enum(options.map((o) => o.key)), z.number().int().min(1).max(10));
var uuid = z.string().uuid();
var sha = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
function out(data, status = 200, cookie2 = "") {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", ...cookie2 ? { "Set-Cookie": cookie2 } : {} } });
}
var fail = (error, status = 400) => out({ error }, status);
var cookie = (t) => "__Host-sabr=" + t + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + (t ? 28800 : 0);
async function POST(req, env) {
  if (!req.headers.get("content-type")?.startsWith("application/json") || ["cross-site", "same-site"].includes(req.headers.get("sec-fetch-site") || "")) return fail("Access denied", 403);
  const raw = await req.text();
  const q = raw.length < 3e3 && await Promise.resolve().then(() => JSON.parse(raw)).catch(() => null);
  if (!q || typeof q.action !== "string") return fail("Invalid request");
  const db = env.DB, now = Date.now(), cut = now - 864e5;
  const sql = (s, ...args) => db.prepare(s).bind(...args);
  const token = await sha(req.headers.get("cookie")?.match(/(?:^|; )__Host-sabr=([a-f0-9-]+)/)?.[1] || "");
  const a = q.action;
  if (a === "login") {
    const key = await sha((req.headers.get("CF-Connecting-IP") || "local") + Math.floor(now / 3e5));
    const count = await sql("INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET n=n+1 RETURNING n", key, now + 3e5).first("n");
    if ((count || 0) > 24) return fail("Too many attempts. Try again in five minutes.", 429);
    const hashes = JSON.parse(env.STAFF_HASHES || "{}");
    const hash = await sha(String(q.password));
    const role2 = ["admin", "kitchen", "waiter"].find((r) => hashes[r] === hash);
    if (!role2 || !(role2 === "admin" || role2 === q.view)) return fail("Check the password for this screen.", 401);
    const t = crypto.randomUUID();
    await db.batch([sql("DELETE FROM attempts WHERE expires<?", now), sql("DELETE FROM staff_sessions WHERE expires<? OR token=?", now, token), sql("INSERT INTO staff_sessions VALUES(?,?,?)", await sha(t), role2, now + 288e5), ...Array.from({ length: 20 }, (_, i) => sql("INSERT OR IGNORE INTO cafe_tables VALUES(?,?,0,'')", i + 1, crypto.randomUUID()))]);
    return out({ role: role2 }, 200, cookie(t));
  }
  if (a === "logout") {
    await sql("DELETE FROM staff_sessions WHERE token=?", token).run();
    return out({}, 200, cookie(""));
  }
  const decode = (t) => ({ ...t, basket: JSON.parse(t.basket) });
  if (["guest", "place", "track", "request"].includes(a)) {
    if (!uuid.safeParse(q.room).success) return fail("Scan the current table code.", 403);
    const seat = await sql("SELECT seat FROM cafe_tables WHERE room=?", q.room).first("seat");
    if (!seat) return fail("This table code has expired. Please scan again.", 403);
    if (a === "guest") return out({ seat });
    if (a === "request") {
      if (!["Water", "Bill", "Waiter"].includes(q.kind)) return fail("Unknown request");
      const result = await sql("UPDATE cafe_tables SET busy=1,request=? WHERE room=? AND request=''", q.kind, q.room).run();
      return result.meta.changes ? out({ ok: true }) : fail("Your table already has a pending request.", 409);
    }
    if (!uuid.safeParse(q.id).success) return fail("Invalid ticket");
    if (a === "place") {
      const parsed = basket.safeParse(q.basket);
      if (!parsed.success || !total(parsed.data) || Object.values(parsed.data).reduce((n, m) => n + m, 0) > 30) return fail("Choose 1\u201330 items.");
      await db.batch([sql("DELETE FROM tickets WHERE time<?", cut), sql("INSERT OR IGNORE INTO tickets(id,room,seat,basket,total,state,time) SELECT ?,room,seat,?,?,0,? FROM cafe_tables WHERE room=? AND (SELECT count(*) FROM tickets WHERE room=? AND time>?)<12", q.id, JSON.stringify(q.basket), total(q.basket), now, q.room, q.room, now - 6e4), sql("UPDATE cafe_tables SET busy=1 WHERE room=?", q.room)]);
    }
    const t = await sql("SELECT * FROM tickets WHERE id=? AND room=? AND time>?", q.id, q.room, cut).first();
    return t ? out([decode(t)]) : fail(a === "track" ? "This ticket expired." : "Please retry in one minute.", 404);
  }
  const role = await sql("SELECT role FROM staff_sessions WHERE token=? AND expires>?", token, now).first("role");
  if (!role || role !== "admin" && role !== q.view) return fail("Sign in to continue.", 401);
  if (a === "advance" && uuid.safeParse(q.id).success && [0, 1, 2].includes(q.state) && (role !== "waiter" || q.state === 2)) {
    await sql("UPDATE tickets SET state=state+1 WHERE id=? AND state=? AND room IN (SELECT room FROM cafe_tables)", q.id, q.state).run();
  } else if (a === "reset" && role === "admin") {
    await db.batch([sql("DELETE FROM tickets WHERE room IN (SELECT room FROM cafe_tables)"), sql("DELETE FROM cafe_tables"), ...Array.from({ length: 20 }, (_, i) => sql("INSERT INTO cafe_tables VALUES(?,?,0,'')", i + 1, crypto.randomUUID()))]);
  } else if (a === "revoke" && role === "admin") {
    await sql("DELETE FROM staff_sessions WHERE token<>?", token).run();
  } else if (["resolve", "seat", "close"].includes(a) && role !== "kitchen" && uuid.safeParse(q.room).success) {
    if (a === "close") {
      const result = await sql("UPDATE cafe_tables SET busy=0,request='',room=? WHERE room=? AND NOT EXISTS (SELECT 1 FROM tickets WHERE room=? AND state<3 AND time>?)", crypto.randomUUID(), q.room, q.room, cut).run();
      if (!result.meta.changes) return fail("Finish active orders before closing the table.", 409);
    } else await sql(a === "seat" ? "UPDATE cafe_tables SET busy=1 WHERE room=?" : "UPDATE cafe_tables SET request='' WHERE room=?", q.room).run();
  } else if (a !== "list") return fail("Permission denied", 403);
  const rows = await sql("SELECT * FROM tickets WHERE time>? AND room IN (SELECT room FROM cafe_tables) ORDER BY time DESC", cut).all();
  const tables = await db.prepare("SELECT * FROM cafe_tables ORDER BY seat").all();
  return out({ role, tables: tables.results, orders: rows.results.map(decode) });
}
export {
  POST
};

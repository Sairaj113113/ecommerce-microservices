"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search, ShoppingBag, UserRound, Package, LayoutDashboard, Plus,
  Minus, Trash2, ArrowRight, CheckCircle2, AlertCircle, RefreshCw,
  Laptop, Headphones, Smartphone, Monitor, X, Menu, ChevronRight,
  ShoppingCart, Clock3, ShieldCheck, Zap, Truck, Heart, LogOut
} from "lucide-react";

const API = {
  users: "http://localhost:8001",
  products: "http://localhost:8002",
  orders: "http://localhost:8003"
};

type Product = {
  id: string; name: string; description?: string; price: string | number;
  is_active: boolean; available_quantity: number; reserved_quantity: number;
};
type User = { id: string; name: string; email: string; phone?: string; is_active: boolean };
type OrderItem = { product_id: string; product_name: string; unit_price: string; quantity: number; subtotal: string };
type Order = { id: string; user_id: string; total_amount: string; status: string; created_at: string; items: OrderItem[] };
type CartLine = { product: Product; quantity: number };

const money = (n: string | number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n || 0));
const shortId = (id: string) => id.slice(0, 8).toUpperCase();

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store"
  });
  const text = await res.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { detail: text }; }
  if (!res.ok) {
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map((x: any) => `${(x.loc || []).join(".")}: ${x.msg}`).join("; ")
      : (typeof detail === "string" ? detail : `Request failed (${res.status})`);
    throw new Error(message);
  }
  return data as T;
}

const categories = [
  { label: "All products", icon: LayoutDashboard },
  { label: "Laptops", icon: Laptop },
  { label: "Phones", icon: Smartphone },
  { label: "Audio", icon: Headphones },
  { label: "Monitors", icon: Monitor }
];

function categoryFor(name: string) {
  const n = name.toLowerCase();
  if (n.includes("phone") || n.includes("mobile")) return "Phones";
  if (n.includes("head") || n.includes("ear") || n.includes("audio")) return "Audio";
  if (n.includes("monitor") || n.includes("display")) return "Monitors";
  if (n.includes("laptop") || n.includes("macbook") || n.includes("notebook")) return "Laptops";
  return "All products";
}
function ProductIcon({ name }: { name: string }) {
  const c = categoryFor(name);
  const Icon = c === "Phones" ? Smartphone : c === "Audio" ? Headphones : c === "Monitors" ? Monitor : Laptop;
  return <Icon size={42} strokeWidth={1.25} />;
}

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [active, setActive] = useState("Shop");
  const [category, setCategory] = useState("All products");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [showUser, setShowUser] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [register, setRegister] = useState({ name: "", email: "", password: "", phone: "" });
  const [newProduct, setNewProduct] = useState({ name: "", description: "", price: "", initial_quantity: "10" });

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("nova-user");
      const savedCart = localStorage.getItem("nova-cart");
      if (savedUser) setUser(JSON.parse(savedUser));
      if (savedCart) setCart(JSON.parse(savedCart));
    } catch {}
    loadProducts();
  }, []);

  useEffect(() => {
    localStorage.setItem("nova-cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (user) {
      localStorage.setItem("nova-user", JSON.stringify(user));
      loadOrders(user.id);
    } else {
      localStorage.removeItem("nova-user");
      setOrders([]);
    }
  }, [user]);

  async function loadProducts() {
    try {
      setLoading(true);
      const data = await request<{ items: Product[]; total: number }>(`${API.products}/api/v1/products`);
      setProducts(data.items || []);
    } catch (e: any) {
      setNotice({ kind: "error", text: `Could not load products. ${e.message}. Check that Product Service is running.` });
    } finally { setLoading(false); }
  }

  async function loadOrders(userId: string) {
    try {
      const data = await request<{ items: Order[]; total: number }>(`${API.orders}/api/v1/users/${userId}/orders`);
      setOrders(data.items || []);
    } catch (e: any) {
      setNotice({ kind: "error", text: `Could not load orders: ${e.message}` });
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      setLoading(true);
      const created = await request<User>(`${API.users}/api/v1/users`, {
        method: "POST", body: JSON.stringify(register)
      });
      setUser(created);
      setShowUser(false);
      setRegister({ name: "", email: "", password: "", phone: "" });
      setNotice({ kind: "success", text: `Welcome, ${created.name}. Your account is ready.` });
    } catch (e: any) { setNotice({ kind: "error", text: e.message }); }
    finally { setLoading(false); }
  }

  async function createProduct(e: React.FormEvent) {
    e.preventDefault();
    try {
      setLoading(true);
      await request(`${API.products}/api/v1/products`, {
        method: "POST",
        body: JSON.stringify({
          name: newProduct.name,
          description: newProduct.description,
          price: Number(newProduct.price),
          initial_quantity: Number(newProduct.initial_quantity)
        })
      });
      setNewProduct({ name: "", description: "", price: "", initial_quantity: "10" });
      setShowAdmin(false);
      await loadProducts();
      setNotice({ kind: "success", text: "Product added successfully." });
    } catch (e: any) { setNotice({ kind: "error", text: e.message }); }
    finally { setLoading(false); }
  }

  function addToCart(product: Product) {
    if (product.available_quantity < 1) return;
    setCart(prev => {
      const found = prev.find(x => x.product.id === product.id);
      if (found) return prev.map(x => x.product.id === product.id
        ? { ...x, quantity: Math.min(x.quantity + 1, product.available_quantity) } : x);
      return [...prev, { product, quantity: 1 }];
    });
    setNotice({ kind: "success", text: `${product.name} added to your bag.` });
  }

  function changeQty(id: string, delta: number) {
    setCart(prev => prev.map(line => line.product.id === id
      ? { ...line, quantity: Math.max(1, Math.min(line.quantity + delta, line.product.available_quantity)) }
      : line));
  }

  function removeFromCart(id: string) { setCart(prev => prev.filter(x => x.product.id !== id)); }

  const cartCount = cart.reduce((n, x) => n + x.quantity, 0);
  const total = cart.reduce((n, x) => n + Number(x.product.price) * x.quantity, 0);
  const visibleProducts = useMemo(() => products.filter(p => {
    const matchesSearch = `${p.name} ${p.description || ""}`.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "All products" || categoryFor(p.name) === category;
    return p.is_active && matchesSearch && matchesCategory;
  }), [products, search, category]);

  async function checkout() {
    if (!user) { setShowUser(true); setNotice({ kind: "error", text: "Create/select your customer profile before checkout." }); return; }
    if (!cart.length) return;
    try {
      setLoading(true);
      const key = `nova-${crypto.randomUUID()}`;
      const created = await request<Order>(`${API.orders}/api/v1/orders`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({
          user_id: user.id,
          items: cart.map(x => ({ product_id: x.product.id, quantity: x.quantity }))
        })
      });
      setCart([]);
      await Promise.all([loadProducts(), loadOrders(user.id)]);
      setActive("Orders");
      setNotice({ kind: "success", text: `Order ${shortId(created.id)} confirmed — ${money(created.total_amount)}.` });
    } catch (e: any) {
      setNotice({ kind: "error", text: `Checkout failed: ${e.message}` });
      await loadProducts();
    } finally { setLoading(false); }
  }

  async function cancelOrder(orderId: string) {
    try {
      setLoading(true);
      await request(`${API.orders}/api/v1/orders/${orderId}/cancel`, { method: "POST" });
      await Promise.all([loadOrders(user!.id), loadProducts()]);
      setNotice({ kind: "success", text: "Cancellation request completed." });
    } catch (e: any) { setNotice({ kind: "error", text: `Could not cancel order: ${e.message}` }); }
    finally { setLoading(false); }
  }

  return (
    <main className="shell">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
        *{box-sizing:border-box} html{scroll-behavior:smooth} body{margin:0;background:#f7f8fa;color:#172033;font-family:'DM Sans',sans-serif}
        button,input{font:inherit} button{cursor:pointer} .shell{min-height:100vh}.topbar{height:76px;background:#fff;border-bottom:1px solid #e9edf2;display:flex;align-items:center;position:sticky;top:0;z-index:20;padding:0 max(calc((100vw - 1240px)/2),28px);gap:34px}
        .brand{display:flex;align-items:center;gap:10px;font:800 22px Manrope,sans-serif;letter-spacing:-1px;color:#172033;white-space:nowrap}.brandmark{width:34px;height:34px;border-radius:11px;background:#315efb;color:#fff;display:grid;place-items:center}
        .nav{display:flex;gap:26px;align-items:center}.nav button{border:0;background:none;color:#697386;font-weight:600;padding:27px 0;border-bottom:2px solid transparent}.nav button.active{color:#315efb;border-color:#315efb}
        .searchbox{margin-left:auto;display:flex;align-items:center;gap:9px;background:#f5f6f8;border:1px solid #edf0f3;border-radius:12px;padding:10px 13px;width:245px;color:#8b95a5}.searchbox input{border:0;outline:0;background:transparent;width:100%;color:#172033}
        .iconbtn{height:42px;min-width:42px;border:1px solid #e8ebf0;background:#fff;border-radius:12px;display:grid;place-items:center;color:#303b50;position:relative}.count{position:absolute;right:-6px;top:-6px;background:#315efb;color:#fff;border-radius:20px;font-size:10px;font-weight:700;padding:3px 6px;border:2px solid #fff}
        .userbtn{display:flex;align-items:center;gap:9px;border:1px solid #e8ebf0;background:#fff;border-radius:12px;padding:8px 12px;color:#263249;font-weight:600;white-space:nowrap}.avatar{height:27px;width:27px;border-radius:9px;background:#e9edff;color:#315efb;display:grid;place-items:center;font-size:12px;font-weight:800}
        .container{max-width:1240px;margin:auto;padding:34px 28px 70px}.hero{background:linear-gradient(115deg,#101b38 0%,#1b2d59 55%,#315efb 100%);border-radius:25px;min-height:330px;padding:52px 55px;color:#fff;position:relative;overflow:hidden;display:flex;align-items:center}.hero:after{content:'';position:absolute;width:430px;height:430px;border-radius:50%;right:7%;top:-115px;border:1px solid #ffffff25;box-shadow:0 0 0 35px #ffffff08,0 0 0 75px #ffffff06}.hero-copy{position:relative;z-index:2;max-width:540px}.eyebrow{font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b8c6ff;font-weight:800}.hero h1{font:800 clamp(34px,4vw,53px)/1.08 Manrope,sans-serif;letter-spacing:-2px;margin:17px 0 14px}.hero p{color:#d5ddf5;line-height:1.7;max-width:440px;margin:0 0 25px}.primary{border:0;background:#315efb;color:#fff;border-radius:11px;padding:12px 18px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:9px;transition:.2s}.primary:hover{background:#244de2;transform:translateY(-1px)}.hero .primary{background:#fff;color:#1e3268}.hero-art{position:absolute;right:11%;top:50%;transform:translateY(-50%);width:270px;height:220px;border-radius:28px;background:linear-gradient(145deg,#ffffff28,#ffffff08);border:1px solid #ffffff30;display:grid;place-items:center;color:#fff;rotate:-8deg;box-shadow:0 25px 70px #07112b55}.hero-art svg{filter:drop-shadow(0 15px 15px #07112b66)}
        .benefits{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:22px 0 38px}.benefit{background:#fff;border:1px solid #edf0f4;border-radius:15px;padding:16px 18px;display:flex;align-items:center;gap:13px}.benefit-icon{width:40px;height:40px;border-radius:12px;background:#eef2ff;color:#315efb;display:grid;place-items:center}.benefit strong{font-size:13px;display:block}.benefit span{font-size:11px;color:#8791a1;display:block;margin-top:3px}
        .sectionhead{display:flex;justify-content:space-between;align-items:end;margin:0 0 19px;gap:15px}.sectionhead h2{font:800 25px Manrope,sans-serif;letter-spacing:-.8px;margin:0}.muted{color:#8993a3;font-size:13px;margin-top:5px}.categories{display:flex;gap:9px;flex-wrap:wrap;margin-bottom:22px}.chip{border:1px solid #e6eaf0;background:#fff;color:#657086;border-radius:30px;padding:9px 14px;font-size:12px;font-weight:700;display:flex;align-items:center;gap:7px}.chip.selected{background:#eef2ff;color:#315efb;border-color:#dbe3ff}
        .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.product{background:#fff;border:1px solid #edf0f4;border-radius:18px;overflow:hidden;transition:.22s}.product:hover{transform:translateY(-4px);box-shadow:0 15px 35px #1b2d5910}.productvisual{height:190px;background:linear-gradient(135deg,#f0f3fa,#e8edfa);display:grid;place-items:center;color:#7e91c4;position:relative}.productvisual:before{content:'';position:absolute;width:140px;height:140px;border-radius:50%;background:#fff9}.productvisual svg{position:relative;z-index:1}.stocktag{position:absolute;top:13px;left:13px;background:#fff;border-radius:30px;padding:6px 9px;font-size:10px;font-weight:800;color:#4c647f;z-index:2}.stocktag.out{color:#c34a4a}.heart{position:absolute;right:13px;top:13px;border:0;background:#ffffffd9;border-radius:50%;width:32px;height:32px;display:grid;place-items:center;color:#8791a1;z-index:2}.productbody{padding:17px}.productbody h3{font:700 15px Manrope,sans-serif;margin:0 0 6px}.productbody p{color:#929baa;font-size:12px;line-height:1.5;height:35px;margin:0 0 15px;overflow:hidden}.productfoot{display:flex;align-items:center;justify-content:space-between}.price{font:800 18px Manrope,sans-serif}.add{border:0;background:#eef2ff;color:#315efb;border-radius:10px;width:38px;height:38px;display:grid;place-items:center}.add:disabled{opacity:.4;cursor:not-allowed}
        .panel{background:#fff;border:1px solid #edf0f4;border-radius:18px;padding:22px}.empty{padding:55px 20px;text-align:center;color:#929baa}.empty svg{margin:auto auto 12px;color:#aab4c4}.empty h3{color:#263249;margin:0 0 6px}.empty p{font-size:13px;margin:0 0 18px}
        .cartlayout{display:grid;grid-template-columns:1.5fr .8fr;gap:20px}.cartrow{display:grid;grid-template-columns:65px 1fr auto auto;gap:15px;align-items:center;padding:15px 0;border-bottom:1px solid #edf0f4}.miniart{width:65px;height:65px;border-radius:13px;background:#eff2fa;display:grid;place-items:center;color:#8395c2}.cartrow h4{margin:0 0 4px;font-size:13px}.cartrow small{color:#929baa}.qty{display:flex;align-items:center;gap:9px;border:1px solid #e8ebf0;border-radius:9px;padding:5px}.qty button{border:0;background:none;display:grid;place-items:center;color:#667085}.remove{border:0;background:none;color:#a4adba}.summaryline{display:flex;justify-content:space-between;color:#7c8798;font-size:13px;margin:13px 0}.summaryline.total{font-size:17px;color:#172033;font-weight:800;border-top:1px solid #edf0f4;padding-top:17px}.full{width:100%;margin-top:13px}
        .ordercard{padding:19px;border:1px solid #edf0f4;border-radius:15px;margin-bottom:13px}.orderhead{display:flex;justify-content:space-between;gap:12px;align-items:center}.orderid{font:800 13px Manrope}.status{font-size:10px;font-weight:800;letter-spacing:.5px;padding:6px 9px;border-radius:30px;background:#e9f8f0;color:#23834e}.orderitems{color:#7e8999;font-size:12px;margin:12px 0}.orderbottom{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #edf0f4;padding-top:12px}.orderbottom strong{font:800 16px Manrope}.ghost{border:1px solid #e5e9ef;background:#fff;border-radius:9px;padding:8px 11px;color:#697386;font-size:11px;font-weight:700}
        .modalback{position:fixed;inset:0;background:#10182880;z-index:50;display:grid;place-items:center;padding:18px}.modal{background:#fff;width:min(460px,100%);border-radius:20px;padding:26px;box-shadow:0 30px 100px #0003;max-height:90vh;overflow:auto}.modalhead{display:flex;justify-content:space-between;align-items:center;margin-bottom:18px}.modalhead h3{font:800 20px Manrope;margin:0}.close{border:0;background:#f3f5f8;border-radius:9px;width:33px;height:33px;display:grid;place-items:center}.field{display:block;margin:13px 0}.field span{font-size:11px;font-weight:700;color:#687386;display:block;margin-bottom:7px}.field input,.field textarea{width:100%;border:1px solid #e2e7ef;border-radius:10px;padding:12px;outline:none;color:#172033;background:#fff}.field input:focus,.field textarea:focus{border-color:#315efb;box-shadow:0 0 0 3px #315efb15}.field textarea{min-height:70px;resize:vertical}
        .notice{position:fixed;right:24px;bottom:24px;z-index:70;max-width:min(420px,calc(100vw - 32px));padding:14px 17px;border-radius:13px;background:#fff;box-shadow:0 12px 40px #17203320;border:1px solid #e7ebf1;display:flex;gap:10px;align-items:flex-start;font-size:13px}.notice.success{color:#20764b}.notice.error{color:#b54747}.footer{border-top:1px solid #e9edf2;background:#fff;padding:25px 28px;text-align:center;color:#9aa3b1;font-size:11px}.mobilemenu{display:none}
        @media(max-width:900px){.topbar{padding:0 18px;gap:14px}.nav{gap:14px}.searchbox{width:190px}.hero-art{right:5%;opacity:.55}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:650px){.topbar{height:66px}.brand{font-size:19px}.nav{display:none}.searchbox{display:none}.mobilemenu{display:grid}.userbtn span.label{display:none}.container{padding:22px 16px 45px}.hero{padding:35px 25px;min-height:310px}.hero-art{right:-40px;top:75%;width:180px;height:150px;opacity:.22}.hero h1{font-size:38px}.benefits{grid-template-columns:1fr;gap:9px;margin:15px 0 30px}.benefit{padding:12px}.grid{grid-template-columns:1fr 1fr;gap:11px}.productvisual{height:140px}.productbody{padding:12px}.productbody h3{font-size:13px}.productbody p{font-size:10px;height:30px}.price{font-size:15px}.sectionhead h2{font-size:21px}.cartlayout{grid-template-columns:1fr}.cartrow{grid-template-columns:48px 1fr auto;gap:9px}.miniart{width:48px;height:48px}.cartrow .qty{grid-column:2}.remove{grid-column:3;grid-row:1}.orderhead{align-items:flex-start}.footer{padding:20px 14px}}
      `}</style>

      <header className="topbar">
        <div className="brand"><span className="brandmark"><Zap size={19} fill="currentColor"/></span>NOVA<span style={{color:"#315efb"}}>.</span></div>
        <nav className="nav">
          {["Shop", "Orders"].map(item => <button key={item} className={active === item ? "active" : ""} onClick={() => setActive(item)}>{item}</button>)}
        </nav>
        <div className="searchbox"><Search size={17}/><input value={search} onChange={e => {setSearch(e.target.value); setActive("Shop");}} placeholder="Search products..." /></div>
        <button className="iconbtn" onClick={() => setActive("Cart")} aria-label="Shopping cart"><ShoppingBag size={18}/>{cartCount > 0 && <span className="count">{cartCount}</span>}</button>
        <button className="userbtn" onClick={() => setShowUser(true)}><span className="avatar">{user ? user.name.slice(0,1).toUpperCase() : <UserRound size={14}/>}</span><span className="label">{user ? user.name.split(" ")[0] : "Account"}</span></button>
        <button className="iconbtn mobilemenu" onClick={() => setMobileNav(!mobileNav)}><Menu size={18}/></button>
      </header>

      {mobileNav && <div style={{background:"#fff",padding:"12px 18px",display:"flex",gap:10,borderBottom:"1px solid #e9edf2"}}>{["Shop","Cart","Orders"].map(x=><button className="chip" key={x} onClick={()=>{setActive(x);setMobileNav(false)}}>{x}</button>)}</div>}

      <div className="container">
        {active === "Shop" && <>
          <section className="hero">
            <div className="hero-copy">
              <div className="eyebrow">THE NEXT-GEN TECH EDIT</div>
              <h1>Technology that<br/>moves you forward.</h1>
              <p>Discover thoughtfully selected tech essentials, built for your work, play and everything in between.</p>
              <button className="primary" onClick={() => document.getElementById("catalog")?.scrollIntoView({behavior:"smooth"})}>Explore collection <ArrowRight size={16}/></button>
            </div>
            <div className="hero-art"><Laptop size={150} strokeWidth={1}/></div>
          </section>
          <section className="benefits">
            <div className="benefit"><div className="benefit-icon"><Truck size={19}/></div><div><strong>Reliable order flow</strong><span>Orders handled by our microservices</span></div></div>
            <div className="benefit"><div className="benefit-icon"><ShieldCheck size={19}/></div><div><strong>Live stock checks</strong><span>Inventory checked before checkout</span></div></div>
            <div className="benefit"><div className="benefit-icon"><Zap size={19}/></div><div><strong>Fast experience</strong><span>Simple, seamless shopping</span></div></div>
          </section>
          <section id="catalog">
            <div className="sectionhead"><div><h2>Explore our collection</h2><div className="muted">{visibleProducts.length} products available in the store</div></div><button className="ghost" onClick={loadProducts}><RefreshCw size={13} style={{verticalAlign:"middle",marginRight:5}}/>Refresh</button></div>
            <div className="categories">{categories.map(c=>{const Icon=c.icon;return <button key={c.label} className={`chip ${category===c.label?"selected":""}`} onClick={()=>setCategory(c.label)}><Icon size={14}/>{c.label}</button>})}</div>
            {loading && products.length===0 ? <div className="empty"><RefreshCw size={25}/><p>Loading products...</p></div> :
              visibleProducts.length===0 ? <div className="panel empty"><Package size={35}/><h3>No products found</h3><p>Add a product using the admin action or try another search.</p><button className="ghost" onClick={()=>{setSearch("");setCategory("All products")}}>Clear filters</button></div> :
              <div className="grid">{visibleProducts.map(p=><article className="product" key={p.id}>
                <div className="productvisual"><span className={`stocktag ${p.available_quantity<1?"out":""}`}>{p.available_quantity>0?`${p.available_quantity} IN STOCK`:"OUT OF STOCK"}</span><button className="heart" aria-label="Product"><Heart size={15}/></button><ProductIcon name={p.name}/></div>
                <div className="productbody"><h3>{p.name}</h3><p>{p.description || "A great addition to your everyday tech setup."}</p><div className="productfoot"><span className="price">{money(p.price)}</span><button className="add" disabled={p.available_quantity<1} onClick={()=>addToCart(p)} aria-label="Add to cart"><Plus size={19}/></button></div></div>
              </article>)}</div>}
          </section>
        </>}

        {active === "Cart" && <>
          <div className="sectionhead"><div><h2>Your shopping bag</h2><div className="muted">{cartCount} items ready for checkout</div></div><button className="ghost" onClick={()=>setActive("Shop")}>Continue shopping</button></div>
          {cart.length===0 ? <div className="panel empty"><ShoppingCart size={38}/><h3>Your bag is empty</h3><p>Find something you'll love in our collection.</p><button className="primary" onClick={()=>setActive("Shop")}>Browse products <ArrowRight size={15}/></button></div> :
            <div className="cartlayout"><div className="panel">{cart.map(line=><div className="cartrow" key={line.product.id}><div className="miniart"><ProductIcon name={line.product.name}/></div><div><h4>{line.product.name}</h4><small>{money(line.product.price)} each</small><div style={{fontSize:12,fontWeight:800,marginTop:6}}>{money(Number(line.product.price)*line.quantity)}</div></div><div className="qty"><button onClick={()=>changeQty(line.product.id,-1)}><Minus size={13}/></button><b style={{fontSize:12}}>{line.quantity}</b><button onClick={()=>changeQty(line.product.id,1)}><Plus size={13}/></button></div><button className="remove" onClick={()=>removeFromCart(line.product.id)}><Trash2 size={16}/></button></div>)}</div>
              <aside className="panel"><h3 style={{font:"800 17px Manrope",margin:"0 0 18px"}}>Order summary</h3><div className="summaryline"><span>Subtotal</span><span>{money(total)}</span></div><div className="summaryline"><span>Delivery</span><span style={{color:"#23834e"}}>Free</span></div><div className="summaryline"><span>Taxes</span><span>Included</span></div><div className="summaryline total"><span>Total</span><span>{money(total)}</span></div><button className="primary full" disabled={loading} onClick={checkout}>{loading?"Processing...":"Place order"} <ArrowRight size={16}/></button><p style={{fontSize:10,color:"#98a1af",lineHeight:1.6,textAlign:"center"}}>A customer profile is required. Inventory is checked by the backend during checkout.</p></aside>
            </div>}
        </>}

        {active === "Orders" && <>
          <div className="sectionhead"><div><h2>Your orders</h2><div className="muted">Track your recent purchases</div></div><button className="ghost" onClick={()=>user&&loadOrders(user.id)}><RefreshCw size={13} style={{verticalAlign:"middle",marginRight:5}}/>Refresh</button></div>
          {!user ? <div className="panel empty"><UserRound size={35}/><h3>Sign in with your customer profile</h3><p>Create a customer profile to view orders associated with it.</p><button className="primary" onClick={()=>setShowUser(true)}>Create profile</button></div> :
            orders.length===0 ? <div className="panel empty"><Package size={35}/><h3>No orders yet</h3><p>Your confirmed orders will appear here.</p><button className="primary" onClick={()=>setActive("Shop")}>Start shopping</button></div> :
            orders.map(o=><article className="ordercard" key={o.id}><div className="orderhead"><div><div className="orderid">ORDER #{shortId(o.id)}</div><div className="muted">{new Date(o.created_at).toLocaleString()}</div></div><span className="status">{o.status}</span></div><div className="orderitems">{o.items.map(i=>`${i.product_name} × ${i.quantity}`).join(" · ")}</div><div className="orderbottom"><strong>{money(o.total_amount)}</strong>{o.status==="CONFIRMED" && <button className="ghost" onClick={()=>cancelOrder(o.id)}>Cancel order</button>}</div></article>)}
        </>}

        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:32,gap:12,flexWrap:"wrap"}}>
          <button className="ghost" onClick={()=>setShowAdmin(true)}><Plus size={13} style={{verticalAlign:"middle",marginRight:5}}/>Add product (demo admin)</button>
          <span style={{fontSize:10,color:"#a1a9b5"}}>Connected to User :8001 · Product :8002 · Order :8003</span>
        </div>
      </div>

      <footer className="footer">NOVA Store · A demo storefront powered by the Self-Healing Cloud microservices architecture.</footer>

      {showUser && <div className="modalback" onClick={()=>setShowUser(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modalhead"><h3>{user?"Customer profile":"Create your profile"}</h3><button className="close" onClick={()=>setShowUser(false)}><X size={17}/></button></div>
        {user ? <><div style={{background:"#f6f7fb",padding:15,borderRadius:12,marginBottom:15}}><b>{user.name}</b><div className="muted">{user.email}</div><div className="muted">{user.phone}</div></div><button className="ghost" onClick={()=>{setUser(null);setShowUser(false);setNotice({kind:"success",text:"Profile disconnected from this browser."})}}><LogOut size={13} style={{verticalAlign:"middle",marginRight:5}}/>Disconnect profile</button></> :
        <form onSubmit={createUser}><label className="field"><span>FULL NAME</span><input required value={register.name} onChange={e=>setRegister({...register,name:e.target.value})} placeholder="Your name"/></label><label className="field"><span>EMAIL ADDRESS</span><input required type="email" value={register.email} onChange={e=>setRegister({...register,email:e.target.value})} placeholder="you@example.com"/></label><label className="field"><span>PASSWORD</span><input required type="password" minLength={8} value={register.password} onChange={e=>setRegister({...register,password:e.target.value})} placeholder="At least 8 characters"/></label><label className="field"><span>PHONE</span><input value={register.phone} onChange={e=>setRegister({...register,phone:e.target.value})} placeholder="Phone number"/></label><button className="primary full" disabled={loading}>{loading?"Creating...":"Create customer profile"} <ArrowRight size={15}/></button><p style={{fontSize:10,color:"#98a1af"}}>This demo registers a new customer through the User Service. It does not implement password-based login.</p></form>}
      </div></div>}

      {showAdmin && <div className="modalback" onClick={()=>setShowAdmin(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modalhead"><h3>Add a product</h3><button className="close" onClick={()=>setShowAdmin(false)}><X size={17}/></button></div><form onSubmit={createProduct}><label className="field"><span>PRODUCT NAME</span><input required value={newProduct.name} onChange={e=>setNewProduct({...newProduct,name:e.target.value})} placeholder="e.g. Wireless Headphones"/></label><label className="field"><span>DESCRIPTION</span><textarea value={newProduct.description} onChange={e=>setNewProduct({...newProduct,description:e.target.value})} placeholder="Short product description"/></label><label className="field"><span>PRICE (INR)</span><input required type="number" min="0.01" step="0.01" value={newProduct.price} onChange={e=>setNewProduct({...newProduct,price:e.target.value})} placeholder="Price"/></label><label className="field"><span>INITIAL QUANTITY</span><input required type="number" min="0" value={newProduct.initial_quantity} onChange={e=>setNewProduct({...newProduct,initial_quantity:e.target.value})}/></label><button className="primary full" disabled={loading}>{loading?"Saving...":"Create product"} <Plus size={15}/></button></form></div></div>}

      {notice && <div className={`notice ${notice.kind}`}><span>{notice.kind==="success"?<CheckCircle2 size={18}/>:<AlertCircle size={18}/>}</span><span>{notice.text}</span><button onClick={()=>setNotice(null)} style={{border:0,background:"none",marginLeft:8,color:"inherit"}}><X size={14}/></button></div>}
    </main>
  );
}

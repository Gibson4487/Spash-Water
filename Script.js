/* =====================================
   SPASH WATER ERP
   ADVANCED SYSTEM ENGINE
===================================== */

"use strict";

const STORAGE_KEY = "SPASH_WATER_ERP_V3";

const $ = id => document.getElementById(id);

const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
        "&":"&amp;",
        "<":"&lt;",
        ">":"&gt;",
        '"':"&quot;",
        "'":"&#39;"
    }[c]));

const money = value =>
    "KSh " + Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

const today = () => {
    const d = new Date();
    return [
        d.getFullYear(),
        String(d.getMonth()+1).padStart(2,"0"),
        String(d.getDate()).padStart(2,"0")
    ].join("-");
};

const uid = () =>
    Date.now().toString(36) +
    Math.random().toString(36).slice(2,9);

function initialData() {
    return {
        company: "SPASH WATER",
        phone: "",
        sequence: 1,

        // SAMPLE PRICES: change to actual business prices.
        products: [
            {id:"p1",name:"500 ml",price:30,cost:15,stock:0,low:10},
            {id:"p2",name:"5 litres",price:50,cost:25,stock:0,low:10},
            {id:"p3",name:"10 litres",price:80,cost:40,stock:0,low:10},
            {id:"p4",name:"20 litres",price:150,cost:80,stock:0,low:10},
            {id:"p5",name:"Water pack",price:300,cost:180,stock:0,low:10}
        ],

        customers: [],
        sales: [],
        payments: [],
        deliveries: [],
        expenses: [],
        movements: []
    };
}

function validDatabase(data) {
    return data &&
        typeof data.company === "string" &&
        Number.isInteger(data.sequence) &&
        ["products","customers","sales","payments",
         "deliveries","expenses","movements"]
        .every(key => Array.isArray(data[key]));
}

function loadDatabase() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);

        if (!raw) return initialData();

        const data = JSON.parse(raw);

        if (!validDatabase(data)) {
            throw new Error("Invalid saved database");
        }

        return data;

    } catch(error) {
        console.error(error);
        return initialData();
    }
}

let db = loadDatabase();

let currentPage = "dashboard";
let cart = [];
let selectedCustomer = "";
let reportDates = null;
let toastTimer;

const app = $("app");

/* =====================================
   DATABASE TRANSACTIONS
===================================== */

function commit(change) {

    try {
        const copy = JSON.parse(JSON.stringify(db));

        change(copy);

        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(copy)
        );

        db = copy;

        return true;

    } catch(error) {
        console.error(error);

        alert(
            error.message ||
            "Unable to save. Check browser storage."
        );

        return false;
    }
}

function notify(message) {
    const toast = $("toast");

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    },3000);
}

function getProduct(id) {
    return db.products.find(p => p.id === id);
}

function getCustomer(id) {
    return db.customers.find(c => c.id === id);
}

function customerName(id) {
    return getCustomer(id)?.name || "Walk-in customer";
}

function totalOf(list, key) {
    return list.reduce(
        (sum,item) => sum + Number(item[key] || 0),0
    );
}

function paymentTotal(invoiceId) {
    return db.payments
        .filter(p => p.invoiceId === invoiceId)
        .reduce((sum,p) => sum+p.amount,0);
}

function invoiceBalance(sale) {
    return Math.max(
        0,
        Math.round((sale.total-paymentTotal(sale.id))*100)/100
    );
}

function customerBalance(id) {
    return db.sales
        .filter(s => s.customerId === id)
        .reduce((sum,s) => sum+invoiceBalance(s),0);
}

/* =====================================
   REUSABLE INTERFACE COMPONENTS
===================================== */

function heading(title,subtitle) {
    return `
        <div class="page-heading">
            <div>
                <h1>${escapeHTML(title)}</h1>
                <p>${escapeHTML(subtitle)}</p>
            </div>
        </div>
    `;
}

function stat(title,value,icon,color,note) {
    return `
        <div class="stat-card ${color || ""}">
            <div class="stat-top">
                <span>${escapeHTML(title)}</span>
                <div class="stat-icon">${icon}</div>
            </div>
            <div class="stat-value">${value}</div>
            <div class="stat-note">${escapeHTML(note || "")}</div>
        </div>
    `;
}

function panel(title,content,extra="") {
    return `
        <section class="panel">
            <div class="section-header">
                <h3>${escapeHTML(title)}</h3>
                ${extra}
            </div>
            ${content}
        </section>
    `;
}

function button(label,action,value="",type="secondary") {
    return `
        <button class="btn btn-${type}"
                data-action="${action}"
                data-id="${escapeHTML(value)}">
            ${label}
        </button>
    `;
}

function table(headers,rows) {

    return `
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        ${headers.map(h=>`<th>${escapeHTML(h)}</th>`).join("")}
                    </tr>
                </thead>
                <tbody>
                    ${rows.length
                        ? rows.join("")
                        : `<tr><td colspan="${headers.length}"
                           class="empty-state">
                           No records available
                           </td></tr>`
                    }
                </tbody>
            </table>
        </div>
    `;
}

function field(label,name,type="text",value="",extra="") {
    return `
        <div class="form-group">
            <label for="${name}">${escapeHTML(label)}</label>
            <input id="${name}"
                   name="${name}"
                   type="${type}"
                   value="${escapeHTML(value)}"
                   ${extra}>
        </div>
    `;
}

function options(items,selected="") {
    return items.map(item=>`
        <option value="${escapeHTML(item.value)}"
            ${String(item.value)===String(selected)
                ? "selected" : ""}>
            ${escapeHTML(item.label)}
        </option>
    `).join("");
}

function selectField(label,name,items,selected="") {
    return `
        <div class="form-group">
            <label for="${name}">${escapeHTML(label)}</label>
            <select id="${name}" name="${name}">
                ${options(items,selected)}
            </select>
        </div>
    `;
}

function badge(text,type="info") {
    return `<span class="badge ${type}">
        ${escapeHTML(text)}
    </span>`;
}

function chartRow(label,value,max) {
    const width = max > 0
        ? Math.min(100,value/max*100)
        : 0;

    return `
        <div class="chart-row">
            <div class="chart-label">
                <span>${escapeHTML(label)}</span>
                <strong>${escapeHTML(value)}</strong>
            </div>
            <div class="chart-track">
                <div class="chart-fill"
                     style="width:${width}%"></div>
            </div>
        </div>
    `;
}

/* =====================================
   NAVIGATION
===================================== */

const pageNames = {
    dashboard:"Dashboard",
    sales:"Sales & POS",
    customers:"Customers",
    inventory:"Inventory",
    invoices:"Invoices",
    deliveries:"Deliveries",
    expenses:"Expenses",
    reports:"Reports",
    settings:"Settings"
};

const pageRenderers = {
    dashboard: dashboardPage,
    sales: salesPage,
    customers: customersPage,
    inventory: inventoryPage,
    invoices: invoicesPage,
    deliveries: deliveriesPage,
    expenses: expensesPage,
    reports: reportsPage,
    settings: settingsPage
};

function navigate(page) {

    if (!pageRenderers[page]) return;

    currentPage = page;

    $("pageTitle").textContent = pageNames[page];

    document.querySelectorAll(".nav-link")
        .forEach(link => {
            link.classList.toggle(
                "active",
                link.dataset.page === page
            );
        });

    $("sidebar").classList.remove("open");
    $("overlay").classList.remove("show");
    $("notificationPanel").classList.remove("show");

    render();

    window.scrollTo(0,0);
}

function render() {

    app.innerHTML = pageRenderers[currentPage]();

    updateNotifications();

    if (currentPage === "sales") {
        updateBill();
    }

    if (currentPage === "reports") {
        generateReport(false);
    }
}

/* =====================================
   DASHBOARD
===================================== */

function dashboardPage() {

    const day = today();

    const salesToday = db.sales.filter(s=>s.date===day);

    const revenueToday = totalOf(salesToday,"total");

    const receivedToday = db.payments
        .filter(p=>p.date===day)
        .reduce((sum,p)=>sum+p.amount,0);

    const totalDebt = db.sales.reduce(
        (sum,s)=>sum+invoiceBalance(s),0
    );

    const stock = totalOf(db.products,"stock");

    const unitsToday = salesToday.reduce(
        (sum,s)=>sum+
        s.items.reduce((n,i)=>n+i.qty,0),0
    );

    const deliveriesToday = db.deliveries.filter(
        d=>d.date===day && d.status!=="Cancelled"
    ).length;

    const lowStock = db.products.filter(
        p=>p.stock<=p.low
    );

    const productSales = db.products.map(p=>({
        name:p.name,
        units:db.sales.reduce((sum,s)=>sum+
            s.items.filter(i=>i.productId===p.id)
                .reduce((n,i)=>n+i.qty,0),0)
    }));

    const maximum = Math.max(
        1,
        ...productSales.map(p=>p.units)
    );

    const recentSales = db.sales
        .slice()
        .reverse()
        .slice(0,5);

    const recentRows = recentSales.map(s=>`
        <tr>
            <td>${escapeHTML(s.id)}</td>
            <td>${escapeHTML(customerName(s.customerId))}</td>
            <td>${money(s.total)}</td>
            <td>${invoiceBalance(s)===0
                ? badge("Paid","success")
                : badge("Pending","warning")}
            </td>
        </tr>
    `);

    const chart = productSales.map(p=>
        chartRow(p.name,p.units,maximum)
    ).join("");

    return `
        <section class="welcome">
            <div>
                <small>BUSINESS CONTROL CENTRE</small>
                <h1>Welcome to SPASH WATER</h1>
                <p>
                    Manage sales, customers, stock and
                    deliveries from one workspace.
                </p>
            </div>
            <div class="welcome-symbol">💧</div>
        </section>

        ${lowStock.length ? `
            <div class="alert-box">
                ⚠ Low stock alert:
                ${lowStock.map(p=>escapeHTML(p.name)).join(", ")}
            </div>
        ` : ""}

        <div class="section-header">
            <h3>Business Overview</h3>
            <small>${escapeHTML(day)}</small>
        </div>

        <div class="stats-grid">

            ${stat(
                "Sales Today",
                money(revenueToday),
                "↗",
                "blue",
                "Billed today"
            )}

            ${stat(
                "Total Customers",
                db.customers.length,
                "♙",
                "green",
                "Registered customers"
            )}

            ${stat(
                "Units Sold Today",
                unitsToday,
                "▣",
                "purple",
                "Recorded quantities"
            )}

            ${stat(
                "Deliveries Today",
                deliveriesToday,
                "🚚",
                "orange",
                "Excluding cancelled"
            )}

            ${stat(
                "Available Stock",
                stock,
                "▦",
                "",
                "All product units"
            )}

            ${stat(
                "Outstanding Balance",
                money(totalDebt),
                "◈",
                "",
                "Unpaid invoices"
            )}

            ${stat(
                "Money Received Today",
                money(receivedToday),
                "↓",
                "",
                "Recorded payments"
            )}

            ${stat(
                "Low Stock Products",
                lowStock.length,
                "!",
                "",
                "Products needing review"
            )}

        </div>

        <div class="dashboard-grid">

            ${panel(
                "Product Sales Performance",
                `<div class="chart">${chart}</div>`,
                "<small>All recorded sales</small>"
            )}

            ${panel(
                "Quick Actions",
                `<div class="quick-actions">
                    ${button("+ New Sale","navigate","sales","primary")}
                    ${button("+ Customer","navigate","customers")}
                    ${button("+ Add Stock","navigate","inventory")}
                    ${button("+ Delivery","navigate","deliveries")}
                    ${button("+ Expense","navigate","expenses")}
                    ${button("View Reports","navigate","reports")}
                </div>`
            )}

        </div>

        <div style="height:16px"></div>

        ${panel(
            "Recent Transactions",
            table(
                ["Invoice","Customer","Total","Status"],
                recentRows
            ),
            button("View all","navigate","invoices")
        )}
    `;
}

/* =====================================
   SALES AND POINT OF SALE
===================================== */

function salesPage() {

    const products = db.products.map(p=>`
        <button class="product-card"
                data-action="add-product"
                data-id="${escapeHTML(p.id)}">

            <span class="product-icon">💧</span>

            <strong>${escapeHTML(p.name)}</strong>

            <span class="product-price">
                ${money(p.price)}
            </span>

            <small>${p.stock} available</small>

        </button>
    `).join("");

    return `
        ${heading(
            "Sales & Point of Sale",
            "Create customer orders and process payments."
        )}

        <div class="pos-grid">

            ${panel(
                "Select Water Products",
                `<div class="product-grid">${products}</div>`
            )}

            ${panel(
                "Current Order",
                `
                <div class="form-group">
                    <label for="saleCustomer">Customer</label>

                    <select id="saleCustomer">
                        ${options([
                            {value:"",label:"Walk-in customer"},
                            ...db.customers.map(c=>({
                                value:c.id,
                                label:c.name
                            }))
                        ],selectedCustomer)}
                    </select>
                </div>

                <div id="cartItems"></div>

                <div style="height:15px"></div>

                ${field(
                    "Discount (KSh)",
                    "saleDiscount",
                    "number",
                    0,
                    'min="0" step="0.01"'
                )}

                ${field(
                    "Delivery Fee (KSh)",
                    "saleDelivery",
                    "number",
                    0,
                    'min="0" step="0.01"'
                )}

                ${selectField(
                    "Payment Method",
                    "saleMethod",
                    [
                        {value:"Cash",label:"Cash"},
                        {value:"M-Pesa",label:"M-Pesa"},
                        {value:"Credit",label:"Credit"}
                    ]
                )}

                ${field(
                    "Amount Paid",
                    "salePaid",
                    "number",
                    0,
                    'min="0" step="0.01"'
                )}

                <div id="billSummary"></div>

                <button class="btn btn-primary btn-block"
                        data-action="checkout">
                    Complete Sale
                </button>
                `
            )}

        </div>
    `;
}

function addProduct(id) {

    const product = getProduct(id);

    if (!product) return;

    const item = cart.find(i=>i.productId===id);

    const quantity = item?.qty || 0;

    if (quantity+1 > product.stock) {
        notify("Not enough stock for "+product.name);
        return;
    }

    if (item) {
        item.qty++;
    } else {
        cart.push({
            productId:product.id,
            name:product.name,
            price:product.price,
            cost:product.cost,
            qty:1
        });
    }

    updateBill();
}

function changeQuantity(id,amount) {

    const item = cart.find(i=>i.productId===id);

    if (!item) return;

    const product = getProduct(id);

    const next = item.qty+amount;

    if (next<=0) {
        cart = cart.filter(i=>i.productId!==id);
    } else if (product && next<=product.stock) {
        item.qty = next;
    } else {
        notify("Not enough available stock");
    }

    updateBill();
}

function billValues() {

    const subtotal = cart.reduce(
        (sum,i)=>sum+i.price*i.qty,0
    );

    const discount = Number(
        $("saleDiscount")?.value || 0
    );

    const fee = Number(
        $("saleDelivery")?.value || 0
    );

    const total = Math.round(
        (subtotal-discount+fee)*100
    )/100;

    return {subtotal,discount,fee,total};
}

function updateBill() {

    const items = $("cartItems");

    if (!items) return;

    items.innerHTML = cart.length
        ? cart.map(i=>`
            <div class="cart-row">
                <div>
                    <strong>${escapeHTML(i.name)}</strong>
                    <small>${money(i.price)} each</small>
                </div>

                <div class="quantity-control">
                    <button aria-label="Decrease quantity"
                            data-action="decrease"
                            data-id="${escapeHTML(i.productId)}">
                        −
                    </button>

                    <strong>${i.qty}</strong>

                    <button aria-label="Increase quantity"
                            data-action="increase"
                            data-id="${escapeHTML(i.productId)}">
                        +
                    </button>
                </div>

                <strong>${money(i.price*i.qty)}</strong>
            </div>
        `).join("")
        : `<div class="empty-state">
            No products in this order.
           </div>`;

    const bill = billValues();

    $("billSummary").innerHTML = `
        <div class="bill-line">
            <span>Subtotal</span>
            <strong>${money(bill.subtotal)}</strong>
        </div>

        <div class="bill-line">
            <span>Discount</span>
            <strong>− ${money(bill.discount)}</strong>
        </div>

        <div class="bill-line">
            <span>Delivery</span>
            <strong>${money(bill.fee)}</strong>
        </div>

        <div class="bill-total">
            <span>Total</span>
            <span>${money(bill.total)}</span>
        </div>
    `;
}

function checkout() {

    if (!cart.length) {
        notify("Add products first");
        return;
    }

    const customerId = $("saleCustomer").value;
    const method = $("saleMethod").value;
    const paid = Number($("salePaid").value);

    const {subtotal,discount,fee,total} = billValues();

    if (
        !Number.isFinite(discount) ||
        !Number.isFinite(fee) ||
        !Number.isFinite(paid) ||
        discount<0 ||
        discount>subtotal ||
        fee<0 ||
        paid<0 ||
        paid>total
    ) {
        notify("Check discount, fee and payment");
        return;
    }

    if (paid<total && !customerId) {
        notify("Register and select a customer for credit");
        return;
    }

    const id = "SPASH-INV-" +
        String(db.sequence).padStart(5,"0");

    const sale = {
        id,
        date:today(),
        time:new Date().toLocaleTimeString(),
        customerId,
        items:cart.map(i=>({...i})),
        subtotal,
        discount,
        fee,
        total,
        cost:cart.reduce(
            (sum,i)=>sum+i.cost*i.qty,0
        )
    };

    const success = commit(data=>{

        for (const item of sale.items) {

            const product = data.products.find(
                p=>p.id===item.productId
            );

            if (!product || product.stock<item.qty) {
                throw new Error(
                    "Insufficient stock: "+item.name
                );
            }

            product.stock -= item.qty;

            data.movements.push({
                id:uid(),
                date:today(),
                productId:product.id,
                qty:-item.qty,
                reason:"Sale "+id
            });
        }

        data.sequence++;
        data.sales.push(sale);

        if (paid>0) {
            data.payments.push({
                id:uid(),
                invoiceId:id,
                date:today(),
                amount:paid,
                method
            });
        }
    });

    if (success) {
        cart = [];
        selectedCustomer = "";
        navigate("invoices");
        showInvoice(id);
        notify("Sale saved: "+id);
    }
}

/* =====================================
   CUSTOMERS
===================================== */

function customersPage() {

    const rows = db.customers.map(c=>`
        <tr>
            <td>${escapeHTML(c.name)}</td>
            <td>${escapeHTML(c.phone)}</td>
            <td>${escapeHTML(c.location)}</td>
            <td>${escapeHTML(c.category)}</td>
            <td>${money(customerBalance(c.id))}</td>
            <td>
                ${button("Edit","edit-customer",c.id)}
            </td>
        </tr>
    `);

    return `
        ${heading(
            "Customer Management",
            "Register and manage your water customers."
        )}

        ${panel(
            "Add New Customer",
            `
            <form id="customerForm">

                <div class="form-grid">

                    ${field(
                        "Full Name",
                        "customerName",
                        "text",
                        "",
                        "required"
                    )}

                    ${field(
                        "Phone Number",
                        "customerPhone",
                        "tel",
                        "",
                        "required"
                    )}

                    ${field(
                        "Location",
                        "customerLocation"
                    )}

                    ${selectField(
                        "Category",
                        "customerCategory",
                        [
                            {value:"Retail",label:"Retail"},
                            {value:"Wholesale",label:"Wholesale"},
                            {value:"Business",label:"Business"},
                            {value:"Institution",label:"Institution"}
                        ]
                    )}

                </div>

                <button class="btn btn-primary">
                    Register Customer
                </button>

            </form>
            `
        )}

        ${panel(
            "Customer Directory",
            `
            <div class="form-group">
                <label for="customerSearch">
                    Search customers
                </label>
                <input id="customerSearch"
                       placeholder="Search by name or phone">
            </div>

            <div id="customerTable">
                ${table(
                    ["Name","Phone","Location",
                     "Category","Balance","Action"],
                    rows
                )}
            </div>
            `
        )}
    `;
}

function saveCustomer(form) {

    const f = new FormData(form);

    const name = String(f.get("customerName")).trim();
    const phone = String(f.get("customerPhone")).trim();

    if (!name || !phone) {
        notify("Enter customer name and phone");
        return;
    }

    const success = commit(data=>{
        data.customers.push({
            id:uid(),
            name,
            phone,
            location:String(
                f.get("customerLocation")
            ).trim(),
            category:String(
                f.get("customerCategory")
            ),
            date:today()
        });
    });

    if (success) {
        render();
        notify("Customer registered");
    }
}

function editCustomer(id) {

    const c = getCustomer(id);

    if (!c) return;

    openModal(
        "Edit Customer",
        `
        <form id="editCustomerForm"
              data-id="${escapeHTML(id)}">

            ${field("Name","editName","text",c.name,"required")}
            ${field("Phone","editPhone","tel",c.phone,"required")}
            ${field("Location","editLocation","text",c.location)}

            ${selectField(
                "Category",
                "editCategory",
                ["Retail","Wholesale","Business","Institution"]
                    .map(v=>({value:v,label:v})),
                c.category
            )}

            <button class="btn btn-primary">
                Save Changes
            </button>

        </form>
        `
    );
}

function saveCustomerEdit(form) {

    const f = new FormData(form);
    const id = form.dataset.id;

    const name = String(f.get("editName")).trim();
    const phone = String(f.get("editPhone")).trim();

    if (!name || !phone) {
        notify("Name and phone are required");
        return;
    }

    const success = commit(data=>{
        const c = data.customers.find(c=>c.id===id);

        if (!c) throw new Error("Customer not found");

        c.name = name;
        c.phone = phone;
        c.location = String(f.get("editLocation")).trim();
        c.category = String(f.get("editCategory"));
    });

    if (success) {
        closeModal();
        render();
        notify("Customer updated");
    }
}

function searchCustomers(query) {

    const q = query.toLowerCase();

    const rows = db.customers
        .filter(c=>
            `${c.name} ${c.phone} ${c.location}`
            .toLowerCase().includes(q)
        )
        .map(c=>`
            <tr>
                <td>${escapeHTML(c.name)}</td>
                <td>${escapeHTML(c.phone)}</td>
                <td>${escapeHTML(c.location)}</td>
                <td>${escapeHTML(c.category)}</td>
                <td>${money(customerBalance(c.id))}</td>
                <td>${button("Edit","edit-customer",c.id)}</td>
            </tr>
        `);

    $("customerTable").innerHTML = table(
        ["Name","Phone","Location",
         "Category","Balance","Action"],
        rows
    );
}

/* =====================================
   INVENTORY MANAGEMENT
===================================== */

function inventoryPage() {

    const rows = db.products.map(p=>`
        <tr>
            <td>${escapeHTML(p.name)}</td>
            <td><strong>${p.stock}</strong></td>
            <td>${money(p.price)}</td>
            <td>${money(p.cost)}</td>
            <td>${p.low}</td>
            <td>${p.stock<=p.low
                ? badge("Low stock","warning")
                : badge("Available","success")}
            </td>
            <td>${button("Edit","edit-product",p.id)}</td>
        </tr>
    `);

    const movementRows = db.movements
        .slice().reverse()
        .slice(0,50)
        .map(m=>`
            <tr>
                <td>${escapeHTML(m.date)}</td>
                <td>${escapeHTML(
                    getProduct(m.productId)?.name || "Unknown"
                )}</td>
                <td>${m.qty>0?"+":""}${m.qty}</td>
                <td>${escapeHTML(m.reason)}</td>
            </tr>
        `);

    return `
        ${heading(
            "Inventory Management",
            "Control water stock, costs and selling prices."
        )}

        <div class="stats-grid">

            ${stat(
                "Total Stock",
                totalOf(db.products,"stock"),
                "▣",
                "blue",
                "All products"
            )}

            ${stat(
                "Inventory Value",
                money(db.products.reduce(
                    (sum,p)=>sum+p.stock*p.cost,0
                )),
                "◈",
                "green",
                "At recorded cost"
            )}

            ${stat(
                "Products",
                db.products.length,
                "▦",
                "purple",
                "Water categories"
            )}

            ${stat(
                "Low Stock",
                db.products.filter(
                    p=>p.stock<=p.low
                ).length,
                "!",
                "orange",
                "At or below reorder level"
            )}

        </div>

        ${panel(
            "Stock Adjustment",
            `
            <form id="stockForm">

                <div class="form-grid">

                    ${selectField(
                        "Product",
                        "stockProduct",
                        db.products.map(p=>({
                            value:p.id,
                            label:p.name
                        }))
                    )}

                    ${field(
                        "Quantity",
                        "stockQuantity",
                        "number",
                        "",
                        'min="1" step="1" required'
                    )}

                    ${selectField(
                        "Movement Type",
                        "stockType",
                        [
                            {value:"add",label:"Add stock"},
                            {value:"remove",label:"Remove stock"},
                            {value:"set",label:"Set actual stock"}
                        ]
                    )}

                    ${field(
                        "Reason",
                        "stockReason",
                        "text",
                        "",
                        'placeholder="Restock, damage or correction" required'
                    )}

                </div>

                <button class="btn btn-primary">
                    Update Inventory
                </button>

            </form>
            `
        )}

        ${panel(
            "Products & Stock",
            table(
                ["Product","Stock","Selling Price",
                 "Cost","Reorder Level","Status","Action"],
                rows
            ),
            button("+ Product","new-product","","primary")
        )}

        ${panel(
            "Stock Movement History",
            table(
                ["Date","Product","Change","Reason"],
                movementRows
            )
        )}
    `;
}

function saveStock(form) {

    const f = new FormData(form);

    const productId = String(f.get("stockProduct"));
    const qty = Number(f.get("stockQuantity"));
    const type = String(f.get("stockType"));
    const reason = String(f.get("stockReason")).trim();

    if (!Number.isInteger(qty) || qty<1 || !reason) {
        notify("Enter a valid quantity and reason");
        return;
    }

    const success = commit(data=>{

        const p = data.products.find(
            p=>p.id===productId
        );

        if (!p) throw new Error("Product not found");

        let next = p.stock;

        if (type==="add") next += qty;
        if (type==="remove") next -= qty;
        if (type==="set") next = qty;

        if (next<0) {
            throw new Error("Stock cannot be negative");
        }

        const difference = next-p.stock;

        p.stock = next;

        data.movements.push({
            id:uid(),
            date:today(),
            productId,
            qty:difference,
            reason
        });
    });

    if (success) {
        render();
        notify("Inventory updated");
    }
}

function productEditor(id="") {

    const p = getProduct(id) || {
        name:"",
        price:0,
        cost:0,
        low:10
    };

    openModal(
        id ? "Edit Product" : "New Product",
        `
        <form id="productForm"
              data-id="${escapeHTML(id)}">

            ${field(
                "Product Name",
                "productName",
                "text",
                p.name,
                "required"
            )}

            ${field(
                "Selling Price",
                "productPrice",
                "number",
                p.price,
                'min="0" step="0.01" required'
            )}

            ${field(
                "Cost per Unit",
                "productCost",
                "number",
                p.cost,
                'min="0" step="0.01" required'
            )}

            ${field(
                "Low Stock Limit",
                "productLow",
                "number",
                p.low,
                'min="0" step="1" required'
            )}

            <button class="btn btn-primary">
                Save Product
            </button>

        </form>
        `
    );
}

function saveProduct(form) {

    const f = new FormData(form);

    const id = form.dataset.id;

    const name = String(f.get("productName")).trim();

    const price = Number(f.get("productPrice"));

    const cost = Number(f.get("productCost"));

    const low = Number(f.get("productLow"));

    if (
        !name ||
        !Number.isFinite(price) ||
        !Number.isFinite(cost) ||
        price<0 ||
        cost<0 ||
        !Number.isInteger(low) ||
        low<0
    ) {
        notify("Enter valid product details");
        return;
    }

    const success = commit(data=>{

        if (id) {

            const p = data.products.find(p=>p.id===id);

            if (!p) throw new Error("Product not found");

            Object.assign(p,{name,price,cost,low});

        } else {

            data.products.push({
                id:uid(),
                name,
                price,
                cost,
                low,
                stock:0
            });
        }
    });

    if (success) {
        closeModal();
        render();
        notify("Product saved");
    }
}
/* =====================================
   INVOICES AND PAYMENTS
===================================== */

function invoicesPage() {

    const outstanding = db.sales.reduce(
        (sum,s)=>sum+invoiceBalance(s),0
    );

    const received = totalOf(db.payments,"amount");

    const rows = db.sales
        .slice()
        .reverse()
        .map(s=>{

            const paid = paymentTotal(s.id);
            const balance = invoiceBalance(s);

            return `
                <tr>
                    <td>${escapeHTML(s.id)}</td>
                    <td>${escapeHTML(s.date)}</td>
                    <td>${escapeHTML(customerName(s.customerId))}</td>
                    <td>${money(s.total)}</td>
                    <td>${money(paid)}</td>
                    <td>${money(balance)}</td>
                    <td>${balance===0
                        ? badge("Paid","success")
                        : badge("Unpaid","warning")}
                    </td>
                    <td>${button("View","view-invoice",s.id)}</td>
                </tr>
            `;
        });

    return `
        ${heading(
            "Invoices & Payments",
            "Track transactions and customer balances."
        )}

        <div class="stats-grid">

            ${stat(
                "Total Invoices",
                db.sales.length,
                "▤",
                "blue",
                "Recorded transactions"
            )}

            ${stat(
                "Payments Received",
                money(received),
                "↓",
                "green",
                "All recorded payments"
            )}

            ${stat(
                "Outstanding",
                money(outstanding),
                "!",
                "orange",
                "Unpaid balances"
            )}

            ${stat(
                "Paid Invoices",
                db.sales.filter(
                    s=>invoiceBalance(s)===0
                ).length,
                "✓",
                "purple",
                "Fully settled"
            )}

        </div>

        ${panel(
            "Transaction History",
            table(
                ["Invoice","Date","Customer",
                 "Total","Paid","Balance",
                 "Status","Action"],
                rows
            )
        )}
    `;
}

function showInvoice(id) {

    const s = db.sales.find(s=>s.id===id);

    if (!s) return;

    const paid = paymentTotal(id);
    const balance = invoiceBalance(s);

    const rows = s.items.map(i=>`
        <tr>
            <td>${escapeHTML(i.name)}</td>
            <td>${i.qty}</td>
            <td>${money(i.price)}</td>
            <td>${money(i.qty*i.price)}</td>
        </tr>
    `);

    const paymentRows = db.payments
        .filter(p=>p.invoiceId===id)
        .map(p=>`
            <tr>
                <td>${escapeHTML(p.date)}</td>
                <td>${escapeHTML(p.method)}</td>
                <td>${money(p.amount)}</td>
            </tr>
        `);

    openModal(
        "Invoice Details",
        `
        <h2 style="color:var(--primary)">
            💧 ${escapeHTML(db.company)}
        </h2>

        <p class="muted">
            ${escapeHTML(db.phone)}
        </p>

        <div style="height:15px"></div>

        <p><strong>Invoice:</strong> ${escapeHTML(s.id)}</p>
        <p><strong>Date:</strong> ${escapeHTML(s.date)} ${escapeHTML(s.time)}</p>
        <p><strong>Customer:</strong>
            ${escapeHTML(customerName(s.customerId))}
        </p>

        <div style="height:15px"></div>

        ${table(
            ["Product","Qty","Price","Total"],
            rows
        )}

        <div style="height:15px"></div>

        <div class="bill-line">
            <span>Subtotal</span>
            <strong>${money(s.subtotal)}</strong>
        </div>

        <div class="bill-line">
            <span>Discount</span>
            <strong>${money(s.discount)}</strong>
        </div>

        <div class="bill-line">
            <span>Delivery fee</span>
            <strong>${money(s.fee)}</strong>
        </div>

        <div class="bill-total">
            <span>Total</span>
            <span>${money(s.total)}</span>
        </div>

        <div class="bill-line">
            <span>Paid</span>
            <strong>${money(paid)}</strong>
        </div>

        <div class="bill-line">
            <span>Outstanding</span>
            <strong>${money(balance)}</strong>
        </div>

        <div style="height:15px"></div>

        <h3>Payment History</h3>

        ${table(
            ["Date","Method","Amount"],
            paymentRows
        )}

        <div style="height:15px"></div>

        ${balance>0 ? `
            <form id="paymentForm"
                  data-id="${escapeHTML(id)}">

                ${field(
                    "Additional Payment",
                    "paymentAmount",
                    "number",
                    "",
                    `min="0.01"
                     max="${balance}"
                     step="0.01"
                     required`
                )}

                ${selectField(
                    "Payment Method",
                    "paymentMethod",
                    [
                        {value:"Cash",label:"Cash"},
                        {value:"M-Pesa",label:"M-Pesa"}
                    ]
                )}

                <button class="btn btn-primary btn-block">
                    Record Payment
                </button>

            </form>
        ` : badge("Fully Paid","success")}

        <div style="height:15px"></div>

        ${button(
            "Print / Save PDF",
            "print-invoice",
            id,
            "secondary"
        )}
        `
    );
}

function savePayment(form) {

    const id = form.dataset.id;

    const f = new FormData(form);

    const amount = Number(f.get("paymentAmount"));

    const method = String(f.get("paymentMethod"));

    const sale = db.sales.find(s=>s.id===id);

    if (
        !sale ||
        !Number.isFinite(amount) ||
        amount<=0 ||
        amount>invoiceBalance(sale)
    ) {
        notify("Enter a valid payment");
        return;
    }

    const success = commit(data=>{

        data.payments.push({
            id:uid(),
            invoiceId:id,
            date:today(),
            amount,
            method
        });
    });

    if (success) {
        render();
        showInvoice(id);
        notify("Payment recorded");
    }
}

function printInvoice(id) {

    const sale = db.sales.find(s=>s.id===id);

    if (!sale) return;

    const win = window.open("","_blank");

    if (!win) {
        notify("Allow pop-ups to print invoices");
        return;
    }

    const rows = sale.items.map(i=>`
        <tr>
            <td>${escapeHTML(i.name)}</td>
            <td>${i.qty}</td>
            <td>${money(i.price)}</td>
            <td>${money(i.qty*i.price)}</td>
        </tr>
    `).join("");

    win.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta name="viewport"
                  content="width=device-width,initial-scale=1">

            <title>${escapeHTML(sale.id)}</title>

            <style>
                body {
                    font-family:Arial,sans-serif;
                    color:#173552;
                    max-width:750px;
                    margin:auto;
                    padding:25px;
                }

                h1 {color:#087cf0}

                .header {
                    border-bottom:3px solid #087cf0;
                    padding-bottom:15px;
                }

                table {
                    width:100%;
                    border-collapse:collapse;
                    margin:20px 0;
                }

                td,th {
                    padding:10px;
                    border-bottom:1px solid #ddd;
                    text-align:left;
                }

                .total {
                    font-size:22px;
                    color:#087cf0;
                    font-weight:bold;
                }
            </style>
        </head>

        <body>

            <div class="header">
                <h1>💧 ${escapeHTML(db.company)}</h1>
                <p>${escapeHTML(db.phone)}</p>
            </div>

            <h2>INVOICE</h2>

            <p>Number: ${escapeHTML(sale.id)}</p>
            <p>Date: ${escapeHTML(sale.date)}</p>
            <p>Customer:
                ${escapeHTML(customerName(sale.customerId))}
            </p>

            <table>
                <thead>
                    <tr>
                        <th>Product</th>
                        <th>Qty</th>
                        <th>Price</th>
                        <th>Total</th>
                    </tr>
                </thead>

                <tbody>${rows}</tbody>
            </table>

            <p>Subtotal: ${money(sale.subtotal)}</p>
            <p>Discount: ${money(sale.discount)}</p>
            <p>Delivery: ${money(sale.fee)}</p>

            <p class="total">
                Total: ${money(sale.total)}
            </p>

            <p>Paid: ${money(paymentTotal(id))}</p>

            <p>Balance: ${money(invoiceBalance(sale))}</p>

            <hr>

            <p>Thank you for choosing SPASH WATER!</p>

        </body>
        </html>
    `);

    win.document.close();
    win.focus();

    setTimeout(()=>win.print(),300);
}

/* =====================================
   DELIVERY MANAGEMENT
===================================== */

const deliveryStatuses = [
    "Pending",
    "Preparing",
    "Out for delivery",
    "Delivered",
    "Cancelled"
];

function deliveriesPage() {

    const rows = db.deliveries
        .slice()
        .reverse()
        .map(d=>`
            <tr>
                <td>${escapeHTML(d.number)}</td>
                <td>${escapeHTML(d.date)}</td>
                <td>${escapeHTML(customerName(d.customerId))}</td>
                <td>${escapeHTML(d.location)}</td>
                <td>${escapeHTML(d.products)}</td>
                <td>${escapeHTML(d.driver)}</td>
                <td>
                    <select class="delivery-status"
                            data-id="${escapeHTML(d.id)}"
                            aria-label="Delivery status">
                        ${options(
                            deliveryStatuses.map(s=>({
                                value:s,
                                label:s
                            })),
                            d.status
                        )}
                    </select>
                </td>
            </tr>
        `);

    return `
        ${heading(
            "Delivery Management",
            "Organise and track customer water deliveries."
        )}

        <div class="stats-grid">

            ${stat(
                "Total Deliveries",
                db.deliveries.length,
                "🚚",
                "blue",
                "All delivery records"
            )}

            ${stat(
                "Pending",
                db.deliveries.filter(
                    d=>d.status==="Pending"
                ).length,
                "◷",
                "orange",
                "Awaiting preparation"
            )}

            ${stat(
                "In Progress",
                db.deliveries.filter(
                    d=>["Preparing","Out for delivery"]
                    .includes(d.status)
                ).length,
                "↗",
                "purple",
                "Preparing or travelling"
            )}

            ${stat(
                "Delivered",
                db.deliveries.filter(
                    d=>d.status==="Delivered"
                ).length,
                "✓",
                "green",
                "Completed deliveries"
            )}

        </div>

        ${panel(
            "Create Delivery",
            `
            <form id="deliveryForm">

                <div class="form-grid">

                    ${selectField(
                        "Customer",
                        "deliveryCustomer",
                        [
                            {value:"",label:"Select customer"},
                            ...db.customers.map(c=>({
                                value:c.id,
                                label:c.name
                            }))
                        ]
                    )}

                    ${field(
                        "Delivery Location",
                        "deliveryLocation",
                        "text",
                        "",
                        "required"
                    )}

                    ${field(
                        "Water Products and Quantities",
                        "deliveryProducts",
                        "text",
                        "",
                        'placeholder="Example: 5 × 20 litres" required'
                    )}

                    ${field(
                        "Driver / Delivery Person",
                        "deliveryDriver"
                    )}

                    ${field(
                        "Delivery Date",
                        "deliveryDate",
                        "date",
                        today(),
                        "required"
                    )}

                    ${field(
                        "Delivery Fee (Reference Only)",
                        "deliveryFee",
                        "number",
                        0,
                        'min="0" step="0.01"'
                    )}

                </div>

                <button class="btn btn-primary">
                    Create Delivery
                </button>

            </form>
            `
        )}

        ${panel(
            "Delivery Orders",
            table(
                ["Number","Date","Customer",
                 "Location","Products","Driver","Status"],
                rows
            )
        )}
    `;
}

function saveDelivery(form) {

    const f = new FormData(form);

    const customerId = String(f.get("deliveryCustomer"));

    const location = String(
        f.get("deliveryLocation")
    ).trim();

    const products = String(
        f.get("deliveryProducts")
    ).trim();

    const driver = String(
        f.get("deliveryDriver")
    ).trim();

    const date = String(f.get("deliveryDate"));

    const fee = Number(f.get("deliveryFee"));

    if (
        !customerId ||
        !getCustomer(customerId) ||
        !location ||
        !products ||
        !date ||
        !Number.isFinite(fee) ||
        fee<0
    ) {
        notify("Select a customer and enter valid delivery details");
        return;
    }

    const success = commit(data=>{

        const number = "SPASH-DEL-" +
            String(data.deliveries.length+1)
                .padStart(5,"0");

        data.deliveries.push({
            id:uid(),
            number,
            customerId,
            location,
            products,
            driver,
            date,
            fee,
            status:"Pending"
        });
    });

    if (success) {
        render();
        notify("Delivery created");
    }
}

function changeDeliveryStatus(id,status) {

    if (!deliveryStatuses.includes(status)) return;

    const success = commit(data=>{

        const d = data.deliveries.find(
            d=>d.id===id
        );

        if (!d) throw new Error("Delivery not found");

        d.status = status;
    });

    if (success) {
        render();
        notify("Delivery status updated");
    }
}

/* =====================================
   EXPENSE MANAGEMENT
===================================== */

const expenseCategories = [
    "Water production",
    "Electricity",
    "Rent",
    "Transport",
    "Salaries",
    "Packaging",
    "Bottle purchases",
    "Maintenance",
    "Marketing",
    "Other"
];

function expensesPage() {

    const rows = db.expenses
        .slice()
        .reverse()
        .map(e=>`
            <tr>
                <td>${escapeHTML(e.date)}</td>
                <td>${escapeHTML(e.category)}</td>
                <td>${escapeHTML(e.description)}</td>
                <td>${money(e.amount)}</td>
            </tr>
        `);

    return `
        ${heading(
            "Business Expenses",
            "Record and monitor operating expenses."
        )}

        <div class="stats-grid">

            ${stat(
                "Total Expenses",
                money(totalOf(db.expenses,"amount")),
                "◈",
                "orange",
                "All recorded expenses"
            )}

            ${stat(
                "Today's Expenses",
                money(totalOf(
                    db.expenses.filter(
                        e=>e.date===today()
                    ),
                    "amount"
                )),
                "↓",
                "blue",
                "Recorded today"
            )}

        </div>

        ${panel(
            "Record Expense",
            `
            <form id="expenseForm">

                <div class="form-grid">

                    ${selectField(
                        "Category",
                        "expenseCategory",
                        expenseCategories.map(c=>({
                            value:c,
                            label:c
                        }))
                    )}

                    ${field(
                        "Description",
                        "expenseDescription",
                        "text",
                        "",
                        "required"
                    )}

                    ${field(
                        "Amount (KSh)",
                        "expenseAmount",
                        "number",
                        "",
                        'min="0.01" step="0.01" required'
                    )}

                    ${field(
                        "Expense Date",
                        "expenseDate",
                        "date",
                        today(),
                        "required"
                    )}

                </div>

                <button class="btn btn-primary">
                    Save Expense
                </button>

            </form>
            `
        )}

        ${panel(
            "Expense History",
            table(
                ["Date","Category","Description","Amount"],
                rows
            )
        )}
    `;
}

function saveExpense(form) {

    const f = new FormData(form);

    const category = String(
        f.get("expenseCategory")
    );

    const description = String(
        f.get("expenseDescription")
    ).trim();

    const amount = Number(
        f.get("expenseAmount")
    );

    const date = String(
        f.get("expenseDate")
    );

    if (
        !description ||
        !date ||
        !Number.isFinite(amount) ||
        amount<=0
    ) {
        notify("Enter valid expense details");
        return;
    }

    const success = commit(data=>{

        data.expenses.push({
            id:uid(),
            category,
            description,
            amount,
            date
        });
    });

    if (success) {
        render();
        notify("Expense saved");
    }
}

/* =====================================
   FINANCIAL REPORTS
===================================== */

function reportsPage() {

    const monthStart = today().slice(0,7)+"-01";

    const from = reportDates?.from || monthStart;

    const to = reportDates?.to || today();

    return `
        ${heading(
            "Financial Reports",
            "Analyse sales, payments, expenses and stock."
        )}

        ${panel(
            "Report Date Range",
            `
            <form id="reportForm">

                <div class="form-grid">

                    ${field(
                        "From",
                        "reportFrom",
                        "date",
                        from,
                        "required"
                    )}

                    ${field(
                        "To",
                        "reportTo",
                        "date",
                        to,
                        "required"
                    )}

                </div>

                <div class="button-group">

                    <button class="btn btn-primary">
                        Generate Report
                    </button>

                    ${button(
                        "Export Sales CSV",
                        "export-sales"
                    )}

                    ${button(
                        "Export Expenses CSV",
                        "export-expenses"
                    )}

                </div>

            </form>
            `
        )}

        <div id="reportResult"></div>
    `;
}

function generateReport(readInputs=true) {

    const target = $("reportResult");

    if (!target) return;

    let from = today().slice(0,7)+"-01";
    let to = today();

    if (readInputs || reportDates) {
        from = $("reportFrom").value;
        to = $("reportTo").value;
    }

    if (!from || !to || from>to) {
        notify("Choose a valid date range");
        return;
    }

    reportDates = {from,to};

    const inRange = date =>
        date>=from && date<=to;

    const sales = db.sales.filter(
        s=>inRange(s.date)
    );

    const payments = db.payments.filter(
        p=>inRange(p.date)
    );

    const expenses = db.expenses.filter(
        e=>inRange(e.date)
    );

    const deliveries = db.deliveries.filter(
        d=>inRange(d.date)
    );

    const billed = totalOf(sales,"total");

    const deliveryFees = totalOf(sales,"fee");

    const discounts = totalOf(sales,"discount");

    const productRevenue = sales.reduce(
        (sum,s)=>sum+s.subtotal-s.discount,0
    );

    const cost = totalOf(sales,"cost");

    const cashReceived = totalOf(payments,"amount");

    const operatingExpenses = totalOf(
        expenses,"amount"
    );

    const grossProfit = productRevenue-cost;

    const operatingResult =
        grossProfit+deliveryFees-operatingExpenses;

    const productData = db.products.map(p=>{

        const units = sales.reduce(
            (sum,s)=>sum+
            s.items.filter(i=>i.productId===p.id)
                .reduce((n,i)=>n+i.qty,0),
            0
        );

        const revenue = sales.reduce(
            (sum,s)=>sum+
            s.items.filter(i=>i.productId===p.id)
                .reduce((n,i)=>n+i.qty*i.price,0),
            0
        );

        return {name:p.name,units,revenue};
    });

    const maxUnits = Math.max(
        1,
        ...productData.map(p=>p.units)
    );

    const expenseRows = expenseCategories.map(c=>{

        const amount = expenses
            .filter(e=>e.category===c)
            .reduce((sum,e)=>sum+e.amount,0);

        return `
            <tr>
                <td>${escapeHTML(c)}</td>
                <td>${money(amount)}</td>
            </tr>
        `;
    });

    target.innerHTML = `

        <div class="stats-grid">

            ${stat(
                "Total Billed",
                money(billed),
                "↗",
                "blue",
                "Including delivery fees"
            )}

            ${stat(
                "Cash Received",
                money(cashReceived),
                "↓",
                "green",
                "Payments in this period"
            )}

            ${stat(
                "Product Cost",
                money(cost),
                "▣",
                "",
                "Recorded unit costs"
            )}

            ${stat(
                "Operating Expenses",
                money(operatingExpenses),
                "◈",
                "orange",
                "Expenses in this period"
            )}

            ${stat(
                "Gross Profit",
                money(grossProfit),
                "↗",
                "purple",
                "Product revenue minus cost"
            )}

            ${stat(
                "Operating Result",
                money(operatingResult),
                "▥",
                "",
                "Estimated accrual result"
            )}

            ${stat(
                "Delivery Fees Billed",
                money(deliveryFees),
                "🚚",
                "",
                "Not necessarily collected"
            )}

            ${stat(
                "Discounts",
                money(discounts),
                "↓",
                "",
                "Sales discounts"
            )}

            ${stat(
                "Deliveries",
                deliveries.filter(
                    d=>d.status!=="Cancelled"
                ).length,
                "🚚",
                "",
                "Excluding cancelled"
            )}

        </div>

        ${panel(
            "Sales by Product",
            `<div class="chart">
                ${productData.map(p=>
                    chartRow(p.name,p.units,maxUnits)
                ).join("")}
            </div>`
        )}

        ${panel(
            "Product Performance",
            table(
                ["Product","Units Sold",
                 "Revenue Before Discount"],
                productData.map(p=>`
                    <tr>
                        <td>${escapeHTML(p.name)}</td>
                        <td>${p.units}</td>
                        <td>${money(p.revenue)}</td>
                    </tr>
                `)
            )
        )}

        ${panel(
            "Expense Breakdown",
            table(
                ["Category","Amount"],
                expenseRows
            )
        )}

        ${panel(
            "Current Inventory Valuation",
            `
            <div class="total-value">
                ${money(db.products.reduce(
                    (sum,p)=>sum+p.stock*p.cost,0
                ))}
            </div>

            <p class="muted">
                Based on current stock multiplied by
                recorded unit cost.
            </p>
            `
        )}
    `;
}

/* =====================================
   CSV EXPORT
===================================== */

function downloadFile(content,name,type) {

    const blob = new Blob(
        [content],
        {type}
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = name;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(()=>{
        URL.revokeObjectURL(url);
    },1500);
}

function makeCSV(rows) {

    return rows.map(row=>
        row.map(value=>
            `"${String(value)
                .replace(/^[=+\-@]/,"'$&")
                .replace(/"/g,'""')}"`
        ).join(",")
    ).join("\n");
}

function exportSales() {

    const rows = [
        [
            "Invoice","Date","Customer",
            "Subtotal","Discount","Delivery",
            "Total","Paid","Balance"
        ],

        ...db.sales.map(s=>[
            s.id,
            s.date,
            customerName(s.customerId),
            s.subtotal,
            s.discount,
            s.fee,
            s.total,
            paymentTotal(s.id),
            invoiceBalance(s)
        ])
    ];

    downloadFile(
        makeCSV(rows),
        "SPASH-sales-"+today()+".csv",
        "text/csv;charset=utf-8"
    );
}

function exportExpenses() {

    const rows = [
        ["Date","Category","Description","Amount"],

        ...db.expenses.map(e=>[
            e.date,
            e.category,
            e.description,
            e.amount
        ])
    ];

    downloadFile(
        makeCSV(rows),
        "SPASH-expenses-"+today()+".csv",
        "text/csv;charset=utf-8"
    );
}

/* =====================================
   SYSTEM SETTINGS AND BACKUP
===================================== */

function settingsPage() {

    return `
        ${heading(
            "System Settings",
            "Manage business details and protect your data."
        )}

        ${panel(
            "Business Information",
            `
            <form id="settingsForm">

                ${field(
                    "Business Name",
                    "companyName",
                    "text",
                    db.company,
                    "required"
                )}

                ${field(
                    "Business Phone",
                    "companyPhone",
                    "tel",
                    db.phone
                )}

                <button class="btn btn-primary">
                    Save Settings
                </button>

            </form>
            `
        )}

        ${panel(
            "Appearance",
            `
            <p class="muted">
                Switch between light and dark mode.
            </p>

            <div style="height:12px"></div>

            ${button(
                "Toggle Dark / Light Mode",
                "theme"
            )}
            `
        )}

        ${panel(
            "Database Backup",
            `
            <p class="muted">
                Download a backup containing your products,
                customers, sales, payments, deliveries
                and expenses.
            </p>

            <div style="height:15px"></div>

            ${button(
                "Download Database Backup",
                "backup",
                "",
                "primary"
            )}

            <div style="height:20px"></div>

            <div class="form-group">

                <label for="restoreFile">
                    Restore Database Backup
                </label>

                <input type="file"
                       id="restoreFile"
                       accept=".json,application/json">

            </div>

            <div class="alert-box">
                Restoring replaces the current local database.
                Download your existing backup first.
            </div>
            `
        )}
    `;
}

function saveSettings(form) {

    const f = new FormData(form);

    const company = String(
        f.get("companyName")
    ).trim();

    const phone = String(
        f.get("companyPhone")
    ).trim();

    if (!company) {
        notify("Enter a business name");
        return;
    }

    const success = commit(data=>{
        data.company = company;
        data.phone = phone;
    });

    if (success) {
        render();
        notify("Settings saved");
    }
}

function backupDatabase() {

    downloadFile(
        JSON.stringify(db,null,2),
        "SPASH-backup-"+today()+".json",
        "application/json"
    );

    notify("Backup download started");
}

function restoreDatabase(file) {

    if (!file) return;

    const reader = new FileReader();

    reader.onload = ()=>{

        try {

            const data = JSON.parse(reader.result);

            if (!validDatabase(data)) {
                throw new Error("Invalid SPASH backup");
            }

            if (!confirm(
                "Replace the current database with this backup?"
            )) return;

            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(data)
            );

            db = data;
            cart = [];
            selectedCustomer = "";

            navigate("dashboard");

            notify("Database restored");

        } catch(error) {

            console.error(error);

            alert(
                "Unable to restore. Check the backup file " +
                "and browser storage."
            );
        }
    };

    reader.onerror = ()=>{
        alert("Unable to read the backup file");
    };

    reader.readAsText(file);
}

/* =====================================
   NOTIFICATION CENTRE
===================================== */

function updateNotifications() {

    const low = db.products.filter(
        p=>p.stock<=p.low
    );

    const pending = db.deliveries.filter(
        d=>["Pending","Preparing","Out for delivery"]
        .includes(d.status)
    );

    const debt = db.sales.filter(
        s=>invoiceBalance(s)>0
    );

    const items = [
        ...low.map(p=>
            `⚠ ${p.name}: only ${p.stock} units available.`
        ),

        ...pending.slice(0,5).map(d=>
            `🚚 ${d.number}: ${d.status}.`
        ),

        ...debt.slice(0,5).map(s=>
            `▤ ${s.id}: outstanding ${money(invoiceBalance(s))}.`
        )
    ];

    $("notificationDot").classList.toggle(
        "hidden",
        items.length===0
    );

    $("notificationList").innerHTML = items.length
        ? items.map(item=>`
            <div class="notification-item">
                ${escapeHTML(item)}
            </div>
        `).join("")
        : `<div class="empty-state">
            No current notifications
           </div>`;
}

/* =====================================
   DARK MODE
===================================== */

function applyTheme() {

    try {

        const theme = localStorage.getItem(
            STORAGE_KEY+"_THEME"
        );

        document.body.classList.toggle(
            "dark",
            theme==="dark"
        );

    } catch(error) {
        console.error(error);
    }

    $("themeButton").textContent =
        document.body.classList.contains("dark")
        ? "☀"
        : "☾";
}

function toggleTheme() {

    const dark = document.body.classList.toggle("dark");

    try {
        localStorage.setItem(
            STORAGE_KEY+"_THEME",
            dark ? "dark" : "light"
        );
    } catch(error) {
        console.error(error);
    }

    $("themeButton").textContent =
        dark ? "☀" : "☾";
}

/* =====================================
   MODAL CONTROLS
===================================== */

function openModal(title,content) {

    $("modalTitle").textContent = title;

    $("modalContent").innerHTML = content;

    $("modal").classList.add("show");
}

function closeModal() {

    $("modal").classList.remove("show");

    $("modalContent").innerHTML = "";
}

/* =====================================
   SIDEBAR AND HEADER EVENTS
===================================== */

document.querySelectorAll(".nav-link")
    .forEach(link=>{

        link.addEventListener("click",()=>{
            navigate(link.dataset.page);
        });
    });

$("menuButton").addEventListener("click",()=>{

    $("sidebar").classList.toggle("open");

    $("overlay").classList.toggle("show");
});

$("overlay").addEventListener("click",()=>{

    $("sidebar").classList.remove("open");

    $("overlay").classList.remove("show");
});

$("themeButton").addEventListener(
    "click",
    toggleTheme
);

$("notificationButton").addEventListener(
    "click",
    ()=>{

        $("notificationPanel").classList.toggle("show");

        updateNotifications();
    }
);

$("closeNotifications").addEventListener(
    "click",
    ()=>{

        $("notificationPanel").classList.remove("show");
    }
);

$("closeModal").addEventListener(
    "click",
    closeModal
);

$("modal").addEventListener("click",event=>{

    if (event.target===$("modal")) {
        closeModal();
    }
});

/* =====================================
   CENTRAL BUTTON CONTROLLER
===================================== */

document.addEventListener("click",event=>{

    const button = event.target.closest(
        "[data-action]"
    );

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id || "";

    switch(action) {

        case "navigate":
            navigate(id);
            break;

        case "add-product":
            addProduct(id);
            break;

        case "increase":
            changeQuantity(id,1);
            break;

        case "decrease":
            changeQuantity(id,-1);
            break;

        case "checkout":
            checkout();
            break;

        case "edit-customer":
            editCustomer(id);
            break;

        case "new-product":
            productEditor();
            break;

        case "edit-product":
            productEditor(id);
            break;

        case "view-invoice":
            showInvoice(id);
            break;

        case "print-invoice":
            printInvoice(id);
            break;

        case "export-sales":
            exportSales();
            break;

        case "export-expenses":
            exportExpenses();
            break;

        case "backup":
            backupDatabase();
            break;

        case "theme":
            toggleTheme();
            break;
    }
});

/* =====================================
   FORM CONTROLLER
===================================== */

document.addEventListener("submit",event=>{

    const form = event.target;

    if (!form.id) return;

    const handlers = {
        customerForm:saveCustomer,
        editCustomerForm:saveCustomerEdit,
        stockForm:saveStock,
        productForm:saveProduct,
        paymentForm:savePayment,
        deliveryForm:saveDelivery,
        expenseForm:saveExpense,
        settingsForm:saveSettings
    };

    if (handlers[form.id]) {

        event.preventDefault();

        handlers[form.id](form);
    }

    if (form.id==="reportForm") {

        event.preventDefault();

        generateReport(true);
    }
});

/* =====================================
   INPUT AND CHANGE EVENTS
===================================== */

document.addEventListener("input",event=>{

    const id = event.target.id;

    if (
        ["saleDiscount","saleDelivery","salePaid"]
        .includes(id)
    ) {
        updateBill();
    }

    if (id==="customerSearch") {
        searchCustomers(event.target.value);
    }
});

document.addEventListener("change",event=>{

    const target = event.target;

    if (target.id==="saleCustomer") {

        selectedCustomer = target.value;
    }

    if (target.classList.contains("delivery-status")) {

        changeDeliveryStatus(
            target.dataset.id,
            target.value
        );
    }

    if (target.id==="restoreFile") {

        restoreDatabase(target.files[0]);
    }
});

/* =====================================
   START THE SYSTEM
===================================== */

applyTheme();

navigate("dashboard");
/* SPASH WATER APP INSTALLATION */

if ("serviceWorker" in navigator) {

    window.addEventListener("load", () => {

        navigator.serviceWorker
            .register("./service-worker.js")
            .then(registration => {

                console.log(
                    "SPASH WATER offline support ready",
                    registration.scope
                );

            })
            .catch(error => {

                console.log(
                    "Service worker error:",
                    error
                );

            });

    });

}

import { useEffect, useState } from "react";
import "./App.css";

const API_URL = "http://localhost:5000";

const initialProducts = [
  {
    id: "demo-1",
    name: "Wireless Headphones",
    description: "Quality wireless headphones for everyday listening.",
    category: "Electronics",
    price: 2499,
    stock: 10,
    oldPrice: 3299,
    image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700",
    shop: "Tech Corner",
  },
  {
    id: "demo-2",
    name: "Minimal Wrist Watch",
    description: "A clean, minimal wrist watch for everyday use.",
    category: "Fashion",
    price: 1899,
    stock: 10,
    oldPrice: 2499,
    image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
    shop: "Urban Store",
  },
  {
    id: "demo-3",
    name: "Modern Backpack",
    description: "A practical backpack for daily use and travel.",
    category: "Fashion",
    price: 1599,
    stock: 10,
    oldPrice: 1999,
    image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=700",
    shop: "Daily Needs",
  },
  {
    id: "demo-4",
    name: "Smart Desk Lamp",
    description: "A modern desk lamp for your study or workspace.",
    category: "Home",
    price: 1299,
    stock: 10,
    oldPrice: 1699,
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=700",
    shop: "Home Living",
  },
];

const initialCategories = ["Electronics", "Fashion", "Home", "Grocery", "Other"];

const orderStatuses = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
];

function mapApiOrder(order) {
  return {
    orderId: order._id,
    customer: {
      name: order.customerName,
      phone: order.phone,
      address: order.address || "Address not provided",
      area: order.address || "Bhimdatta",
      deliveryMethod: order.deliveryMethod === "Pickup" ? "pickup" : "delivery",
    },
    items: (order.items || []).map((item) => ({
      id: String(item.product?._id || item.product || ""),
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      image: item.image,
    })),
    subtotal: order.totalAmount,
    status: order.status,
    createdAt: order.createdAt,
  };
}

function App() {
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState(() => {
    try {
      const localProducts = JSON.parse(localStorage.getItem("bheemdatt-products") || "[]");
      const combined = [...initialProducts, ...(Array.isArray(localProducts) ? localProducts : [])];
      return [...new Map(combined.map((product) => [String(product.id), product])).values()];
    } catch {
      return initialProducts;
    }
  });
  const [showSeller, setShowSeller] = useState(false);
  const [sellerProducts, setSellerProducts] = useState([]);
  const [productLoading, setProductLoading] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState("signup");
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderHistoryLoading, setOrderHistoryLoading] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [authForm, setAuthForm] = useState({ name: "", phone: "", password: "" });
  const [showAdmin, setShowAdmin] = useState(false);
  const [sellerForm, setSellerForm] = useState({ owner: "", shop: "", phone: "", area: "Bhimdatta", description: "" });
  const [adminTab, setAdminTab] = useState("overview");
  const [adminOrderSearch, setAdminOrderSearch] = useState("");
  const [adminOrderFilter, setAdminOrderFilter] = useState("All");
  const [newCategory, setNewCategory] = useState("");
  const [categoriesList, setCategoriesList] = useState(() => {
    try { return JSON.parse(localStorage.getItem("bheemdatt-categories")) || initialCategories; }
    catch { return initialCategories; }
  });
  // Seller applications are loaded from MongoDB, not browser demo storage.
  const [sellers, setSellers] = useState([]);
  const [sellerLoading, setSellerLoading] = useState(false);
  const [sellerError, setSellerError] = useState("");
  const [sellerTab, setSellerTab] = useState("overview");
  const [editingProductId, setEditingProductId] = useState(null);
  const [editProductForm, setEditProductForm] = useState({ name: "", description: "", category: "Electronics", price: "", oldPrice: "", image: "", stock: "0" });
  const [productForm, setProductForm] = useState({ name: "", description: "", category: "Electronics", price: "", oldPrice: "", image: "", shop: "My Shop", stock: "10" });
  const [category, setCategory] = useState("All");

  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("bheemdatt-cart")) || [];
    } catch {
      return [];
    }
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [showOrders, setShowOrders] = useState(false);

  // Load saved orders when the app starts
  const [orders, setOrders] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("bheemdatt-orders") || "[]");
    } catch {
      return [];
    }
  });

  // Customer checkout information
  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
    address: "",
    area: "Bhimdatta",
    deliveryMethod: "delivery",
    paymentMethod: "cod",
  });

  // Save cart whenever it changes
  useEffect(() => {
    localStorage.setItem("bheemdatt-cart", JSON.stringify(cart));
  }, [cart]);

  // Save seller products and admin data in this browser
  useEffect(() => {
    localStorage.setItem("bheemdatt-products", JSON.stringify(products));
  }, [products]);

  // Load public marketplace products from MongoDB. Keep demo products if the API is unavailable.
  useEffect(() => {
    async function loadPublicProducts() {
      try {
        const response = await fetch(`${API_URL}/api/products`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not load products");
        const savedProducts = (data.products || []).map((item) => ({
          id: item._id,
          name: item.name,
          description: item.description,
          category: item.category,
          price: item.price,
          oldPrice: item.oldPrice || item.price,
          image: item.image || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
          shop: item.shopName || "Local Shop",
          stock: item.stock ?? 0,
        }));
        // Keep the four original demo listings and any browser-saved listings,
        // while refreshing real MongoDB products from the API.
        setProducts((current) => {
          const combined = [...current, ...savedProducts, ...initialProducts];
          return [...new Map(combined.map((product) => [String(product.id), product])).values()];
        });
      } catch (error) {
        console.error("MongoDB products could not be loaded:", error.message);
      }
    }
    loadPublicProducts();
  }, []);

// Load the logged-in customer's orders from MongoDB and refresh while My Orders is open.
useEffect(() => {
  if (!showOrders || !authUser) return;

  let cancelled = false;

  async function loadMyOrders() {
    const token = localStorage.getItem("bheemdatt-token");
    if (!token) return;

    try {
      setOrderHistoryLoading(true);
      const response = await fetch(`${API_URL}/api/orders/my-orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not load your orders.");
      if (!cancelled) setOrders((data.orders || []).map(mapApiOrder));
    } catch (error) {
      if (!cancelled) console.error("Could not refresh customer orders:", error.message);
    } finally {
      if (!cancelled) setOrderHistoryLoading(false);
    }
  }

  loadMyOrders();
  const refreshId = window.setInterval(loadMyOrders, 8000);

  return () => {
    cancelled = true;
    window.clearInterval(refreshId);
  };
}, [showOrders, authUser]);

// Load real orders for the approved seller whenever the Orders tab is opened.
useEffect(() => {
  if (!showSeller || authUser?.role !== "seller" || sellerTab !== "orders") return;

  let cancelled = false;
  async function loadSellerOrders() {
    const token = localStorage.getItem("bheemdatt-token");
    if (!token) return;

    try {
      setOrderHistoryLoading(true);
      const response = await fetch(`${API_URL}/api/orders/seller`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not load seller orders.");
      if (!cancelled) setOrders((data.orders || []).map(mapApiOrder));
    } catch (error) {
      if (!cancelled) alert(error.message || "Could not load seller orders.");
    } finally {
      if (!cancelled) setOrderHistoryLoading(false);
    }
  }

  loadSellerOrders();
  return () => { cancelled = true; };
}, [showSeller, sellerTab, authUser]);

  // Load only this approved seller's products when the Seller Dashboard opens.
  useEffect(() => {
    if (!showSeller || authUser?.role !== "seller") return;
    async function loadMyProducts() {
      setProductLoading(true);
      try {
        const token = localStorage.getItem("bheemdatt-token");
        const response = await fetch(`${API_URL}/api/products/my-products`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not load your products");
        const savedProducts = (data.products || []).map((item) => ({
          id: item._id,
          name: item.name,
          description: item.description,
          category: item.category,
          price: item.price,
          oldPrice: item.oldPrice || item.price,
          image: item.image || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
          shop: item.shopName || "My Shop",
          stock: item.stock ?? 0,
        }));
        setSellerProducts(savedProducts);
      } catch (error) {
        alert(error.message);
      } finally {
        setProductLoading(false);
      }
    }
    loadMyProducts();
  }, [showSeller, authUser]);

  useEffect(() => {
    localStorage.setItem("bheemdatt-categories", JSON.stringify(categoriesList));
  }, [categoriesList]);



  // Filter products
  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesCategory =
      category === "All" || product.category === category;

    return matchesSearch && matchesCategory;
  });

  // Calculate cart quantity
  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  // Calculate subtotal
  const subtotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  // Add product to cart
  function addToCart(product) {
    const latestProduct = products.find((item) => item.id === product.id) || product;
    const availableStock = Number(latestProduct.stock ?? 0);
    const alreadyInCart = cart.find((item) => item.id === product.id)?.quantity || 0;

    if (availableStock <= 0) {
      alert("Sorry, this product is out of stock.");
      return;
    }
    if (alreadyInCart >= availableStock) {
      alert(`Only ${availableStock} item(s) are available in stock.`);
      return;
    }

    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);
      if (existing) {
        return current.map((item) => item.id === product.id
          ? { ...item, quantity: item.quantity + 1, stock: availableStock }
          : item);
      }
      return [...current, { ...latestProduct, quantity: 1 }];
    });
    setCartOpen(true);
  }

  // Update product quantity without exceeding available inventory
  function updateQuantity(id, change) {
    const product = products.find((item) => item.id === id);
    const availableStock = Number(product?.stock ?? 0);
    setCart((current) => current.map((item) => {
      if (item.id !== id) return item;
      const nextQuantity = item.quantity + change;
      if (nextQuantity > availableStock) {
        alert(`Only ${availableStock} item(s) are available in stock.`);
        return item;
      }
      return { ...item, quantity: nextQuantity };
    }).filter((item) => item.quantity > 0));
  }

  // Remove product
  function removeFromCart(id) {
    setCart((current) => current.filter((item) => item.id !== id));
  }

  

  // Seller dashboard: add a product to MongoDB
  async function handleProductSubmit(event) {
    event.preventDefault();

    if (authUser?.role !== "seller") {
      alert("Only Admin-approved seller accounts can list products. Please log out and log in again after approval.");
      return;
    }

    try {
      setProductLoading(true);
      const token = localStorage.getItem("bheemdatt-token");
      const response = await fetch(`${API_URL}/api/products`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: productForm.name.trim(),
          description: productForm.description.trim(),
          category: productForm.category,
          price: Number(productForm.price),
          oldPrice: Number(productForm.oldPrice || productForm.price),
          image: productForm.image.trim() || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
          stock: Number(productForm.stock),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save product");

      const item = data.product;
      const savedProduct = {
        id: item._id, name: item.name, description: item.description,
        category: item.category, price: item.price, oldPrice: item.oldPrice || item.price,
        image: item.image, shop: item.shopName, stock: item.stock ?? 0,
      };
      setSellerProducts((current) => [savedProduct, ...current]);
      setProducts((current) => [savedProduct, ...current.filter((product) => product.id !== savedProduct.id)]);
      setProductForm({ name: "", description: "", category: "Electronics", price: "", oldPrice: "", image: "", shop: "My Shop", stock: "10" });
      setSellerTab("products");
      alert("Product saved successfully in MongoDB!");
    } catch (error) {
      alert(error.message);
    } finally {
      setProductLoading(false);
    }
  }

  function startEditProduct(product) {
    setEditingProductId(product.id);
    setEditProductForm({
      name: product.name || "",
      description: product.description || "",
      category: product.category || "Other",
      price: String(product.price ?? ""),
      oldPrice: String(product.oldPrice ?? product.price ?? ""),
      image: product.image || "",
      stock: String(product.stock ?? 0),
    });
  }

  function cancelEditProduct() {
    setEditingProductId(null);
    setEditProductForm({ name: "", description: "", category: "Electronics", price: "", oldPrice: "", image: "", stock: "0" });
  }

  async function saveProductEdit(event) {
    event.preventDefault();

    if (authUser?.role !== "seller") {
      alert("Only an approved seller can edit products. Please log in again.");
      return;
    }

    if (!editingProductId) return;

    const token = localStorage.getItem("bheemdatt-token");
    if (!token) {
      alert("Your login session has expired. Please log in again.");
      return;
    }

    const updates = {
      name: editProductForm.name.trim(),
      description: editProductForm.description.trim(),
      category: editProductForm.category,
      price: Number(editProductForm.price),
      oldPrice: Number(editProductForm.oldPrice || editProductForm.price),
      image: editProductForm.image.trim() || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
      stock: Number(editProductForm.stock),
    };

    if (!updates.name || !Number.isFinite(updates.price) || updates.price <= 0 ||
        !Number.isFinite(updates.oldPrice) || updates.oldPrice < 0 ||
        !Number.isInteger(updates.stock) || updates.stock < 0) {
      alert("Please enter a valid product name, price, old price and whole-number stock.");
      return;
    }

    try {
      setProductLoading(true);
      const response = await fetch(`${API_URL}/api/products/${editingProductId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not update product");

      const serverProduct = data.product || data.updatedProduct || {};
      const savedProduct = {
        ...updates,
        ...serverProduct,
        id: serverProduct._id || serverProduct.id || editingProductId,
        shop: serverProduct.shopName || serverProduct.shop || sellerProducts.find((item) => item.id === editingProductId)?.shop || "My Shop",
      };

      setSellerProducts((current) => current.map((product) =>
        product.id === editingProductId ? savedProduct : product
      ));
      setProducts((current) => current.map((product) =>
        product.id === editingProductId ? savedProduct : product
      ));

      cancelEditProduct();
      alert("Product updated successfully!");
    } catch (error) {
      alert(error.message || "Could not update product.");
    } finally {
      setProductLoading(false);
    }
  }

  async function deleteProduct(id) {
    if (!window.confirm("Delete this product from the marketplace?")) return;
    try {
      const token = localStorage.getItem("bheemdatt-token");
      const response = await fetch(`${API_URL}/api/products/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not delete product");
      setSellerProducts((current) => current.filter((product) => product.id !== id));
      setProducts((current) => current.filter((product) => product.id !== id));
    } catch (error) {
      alert(error.message);
    }
  }

  async function submitSellerApplication(event) {
    event.preventDefault();

    if (!authUser) {
      alert("Please log in before registering your shop.");
      setAuthMode("login");
      setShowRegister(false);
      setShowAuth(true);
      return;
    }

    const phone = sellerForm.phone.trim();
    if (!/^\d{10}$/.test(phone)) {
      alert("Please enter a valid 10-digit phone number.");
      return;
    }

    const token = localStorage.getItem("bheemdatt-token");
    try {
      const response = await fetch(`${API_URL}/api/sellers/apply`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopName: sellerForm.shop.trim(),
          phone,
          location: sellerForm.area.trim(),
          description: sellerForm.description.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Application submission failed");

      setSellerForm({ owner: "", shop: "", phone: "", area: "Bhimdatta", description: "" });
      alert("Your shop application has been submitted. Admin will review it.");
      setShowRegister(false);
    } catch (error) {
      alert(error.message || "Could not submit your shop application.");
    }
  }

  async function loadSellerApplications() {
    const token = localStorage.getItem("bheemdatt-token");
    if (!token) {
      setSellerError("Please log in with your Admin account.");
      return;
    }

    setSellerLoading(true);
    setSellerError("");
    try {
      const response = await fetch(`${API_URL}/api/sellers/admin/applications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not load seller applications");

      setSellers((data.applications || []).map((application) => ({
        id: application._id,
        owner: application.owner?.name || "Unknown owner",
        shop: application.shopName,
        phone: application.phone,
        area: application.location,
        description: application.description,
        status: application.status,
      })));
    } catch (error) {
      setSellerError(error.message || "Could not load seller applications.");
    } finally {
      setSellerLoading(false);
    }
  }

  async function updateSellerApproval(id, status) {
    const token = localStorage.getItem("bheemdatt-token");
    try {
      const response = await fetch(`${API_URL}/api/sellers/admin/applications/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not update application");
      await loadSellerApplications();
      alert(`Application ${status.toLowerCase()} successfully.`);
    } catch (error) {
      alert(error.message || "Could not update seller application.");
    }
  }


  async function updateSellerOrderStatus(orderId, status) {
    const token = localStorage.getItem("bheemdatt-token");
    if (!token) {
      alert("Please log in again.");
      return;
    }

    try {
      const response = await fetch(`${API_URL}/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not update order status.");

      setOrders((current) => current.map((order) =>
        order.orderId === orderId ? { ...order, status: data.order.status } : order
      ));
    } catch (error) {
      alert(error.message || "Could not update order status.");
      // Restore the authoritative status from MongoDB after a failed update.
      const tokenNow = localStorage.getItem("bheemdatt-token");
      if (tokenNow) {
        const response = await fetch(`${API_URL}/api/orders/seller`, {
          headers: { Authorization: `Bearer ${tokenNow}` },
        });
        const data = await response.json();
        if (response.ok) setOrders((data.orders || []).map(mapApiOrder));
      }
    }
  }


  // ADMIN: category management
  function addCategory(event) {
    event.preventDefault();
    const value = newCategory.trim();
    if (!value) return;
    if (categoriesList.some((item) => item.toLowerCase() === value.toLowerCase())) {
      alert("That category already exists.");
      return;
    }
    setCategoriesList((current) => [...current, value]);
    setNewCategory("");
  }

  function renameCategory(oldName) {
    const value = window.prompt("Enter the new category name:", oldName);
    if (!value || !value.trim()) return;
    const nextName = value.trim();
    if (categoriesList.some((item) => item.toLowerCase() === nextName.toLowerCase() && item !== oldName)) {
      alert("That category already exists.");
      return;
    }
    setCategoriesList((current) => current.map((item) => item === oldName ? nextName : item));
    setProducts((current) => current.map((product) => product.category === oldName ? { ...product, category: nextName } : product));
    setProductForm((current) => current.category === oldName ? { ...current, category: nextName } : current);
  }

  function removeCategory(name) {
    const used = products.some((product) => product.category === name);
    if (used) {
      alert("This category is used by products. Move or edit those products first.");
      return;
    }
    if (window.confirm(`Delete the category '${name}'?`)) {
      setCategoriesList((current) => current.filter((item) => item !== name));
    }
  }
async function cancelCustomerOrder(orderId) {
  const confirmed = window.confirm(
    "Are you sure you want to cancel this order? The product stock will be restored."
  );

  if (!confirmed) return;

  const token = localStorage.getItem("bheemdatt-token");

  if (!token) {
    alert("Your session has expired. Please log in again.");
    return;
  }

  try {
    setCancellingOrderId(orderId);

    // Cancel the order on the backend.
    const response = await fetch(
      `${API_URL}/api/orders/${orderId}/cancel`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not cancel order.");
    }

    // Update the customer's order list.
    setOrders((current) =>
      current.map((order) =>
        order.orderId === orderId
          ? { ...order, status: "Cancelled" }
          : order
      )
    );

    // Fetch the latest product stock directly from MongoDB.
    const productsResponse = await fetch(`${API_URL}/api/products`);

    const productsData = await productsResponse.json();

    if (!productsResponse.ok) {
      throw new Error(
        productsData.message || "Order cancelled, but stock refresh failed."
      );
    }

    const latestProducts = (productsData.products || []).map((item) => ({
      id: item._id,
      name: item.name,
      description: item.description,
      category: item.category,
      price: item.price,
      oldPrice: item.oldPrice || item.price,
      image:
        item.image ||
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",
      shop: item.shopName || "Local Shop",
      stock: item.stock ?? 0,
    }));

    // Refresh marketplace product stock.
    setProducts((current) =>
      current.map((product) => {
        const latest = latestProducts.find(
          (item) => String(item.id) === String(product.id)
        );

        return latest
          ? { ...product, stock: latest.stock }
          : product;
      })
    );

    // Refresh seller dashboard product stock too.
    setSellerProducts((current) =>
      current.map((product) => {
        const latest = latestProducts.find(
          (item) => String(item.id) === String(product.id)
        );

        return latest
          ? { ...product, stock: latest.stock }
          : product;
      })
    );

    alert(
      "Order cancelled successfully! Product stock has been refreshed."
    );
  } catch (error) {
    alert(error.message || "Could not cancel the order.");
  } finally {
    setCancellingOrderId(null);
  }
}
  async function updateAdminOrderStatus(orderId, status) {
    const currentOrder = orders.find((order) => order.orderId === orderId);
    if (currentOrder?.status === "Cancelled") {
      alert("Cancelled orders are locked and cannot be reopened.");
      return;
    }

    const token = localStorage.getItem("bheemdatt-token");
    try {
      const response = await fetch(`${API_URL}/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not update order status.");
      setOrders((current) => current.map((order) =>
        order.orderId === orderId ? { ...order, status: data.order.status } : order
      ));
    } catch (error) {
      alert(error.message || "Could not update order status.");
    }
  }

  // Restore the authenticated customer from the backend when the app opens.
  useEffect(() => {
    const token = localStorage.getItem("bheemdatt-token");
    if (!token) return;

    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Session expired");
        setAuthUser(data.user);
        setCustomer((current) => ({ ...current, name: data.user.name, phone: data.user.phone }));
      })
      .catch(() => {
        localStorage.removeItem("bheemdatt-token");
        setAuthUser(null);
      });
  }, []);

  // Load all customer orders from MongoDB for the Admin Dashboard.
  useEffect(() => {
    if (!showAdmin || authUser?.role !== "admin") return;

    let cancelled = false;

    async function loadAdminOrders() {
      const token = localStorage.getItem("bheemdatt-token");
      if (!token) return;

      try {
        const response = await fetch(`${API_URL}/api/orders/admin`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not load admin orders.");
        }

        if (!cancelled) {
          setOrders((data.orders || []).map(mapApiOrder));
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Admin order loading failed:", error.message);
        }
      }
    }

    loadAdminOrders();

    const refreshId = window.setInterval(loadAdminOrders, 8000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
    };
  }, [showAdmin, authUser]);

  // Load real seller applications whenever the Admin Dashboard is opened.
  useEffect(() => {
    if (showAdmin && authUser?.role === "admin") {
      loadSellerApplications();
    }
  }, [showAdmin, authUser]);

  // Register or log in through the Express API and MongoDB.
  async function submitAuth(event) {
    event.preventDefault();
    const phone = authForm.phone.trim();
    if (!/^\d{10}$/.test(phone)) {
      alert("Please enter a valid 10-digit phone number.");
      return;
    }
    if (authMode === "signup" && !authForm.name.trim()) {
      alert("Please enter your full name.");
      return;
    }
    if (authForm.password.length < 8) {
      alert("Password must contain at least 8 characters.");
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint = authMode === "signup" ? "register" : "login";
      const response = await fetch(`${API_URL}/api/auth/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(authMode === "signup" ? { name: authForm.name.trim() } : {}),
          phone,
          password: authForm.password,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Authentication failed");

      localStorage.setItem("bheemdatt-token", data.token);
      setAuthUser(data.user);
      setCustomer((current) => ({ ...current, name: data.user.name, phone: data.user.phone }));
      setAuthForm({ name: "", phone: "", password: "" });
      setShowAuth(false);
      alert(authMode === "signup" ? "Account created successfully!" : `Welcome back, ${data.user.name}!`);
    } catch (error) {
      alert(error.message || "Could not connect to the backend. Make sure both servers are running.");
    } finally {
      setAuthLoading(false);
    }
  }

  function logoutCustomer() {
    setAuthUser(null);
    localStorage.removeItem("bheemdatt-token");
    setShowSeller(false);
    setShowAdmin(false);
    setSellerProducts([]);
    setEditingProductId(null);
    setShowOrders(false);
    alert("You have been logged out.");
  }

  // Update customer information
  function handleCustomerChange(event) {
    const { name, value } = event.target;

    setCustomer((current) => ({
      ...current,
      [name]: value,
    }));
  }

  // Open checkout
  function openCheckout() {
    if (cart.length === 0) return;
    setCartOpen(false);
    if (!authUser) {
      setAuthMode("login");
      setShowAuth(true);
      alert("Please log in or create an account before checkout.");
      return;
    }
    setCustomer((current) => ({ ...current, name: authUser.name, phone: authUser.phone }));
    setCheckoutOpen(true);
  }

  // Place order
 
async function placeOrder(event) {
  event.preventDefault();

  if (!authUser) {
    alert("Please log in before placing an order.");
    return;
  }

  if (cart.length === 0) {
    alert("Your cart is empty.");
    return;
  }

  // Only real MongoDB products can be ordered.
  const invalidItem = cart.find(
    (item) => !/^[0-9a-fA-F]{24}$/.test(String(item.id))
  );

  if (invalidItem) {
    alert(`${invalidItem.name} is a demo product. Please order a real marketplace product.`);
    return;
  }

  if (
    customer.deliveryMethod === "delivery" &&
    (!customer.area.trim() || !customer.address.trim())
  ) {
    alert("Please enter your delivery area and full address.");
    return;
  }

  const token = localStorage.getItem("bheemdatt-token");

  if (!token) {
    alert("Your session has expired. Please log in again.");
    return;
  }

  try {
    setOrderLoading(true);

    const address =
      customer.deliveryMethod === "pickup"
        ? `Shop pickup - ${customer.area || "Bhimdatta"}`
        : `${customer.area}, ${customer.address}`.trim();

    const response = await fetch(`${API_URL}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        customerName: customer.name.trim(),
        phone: customer.phone.trim(),
        address,
        paymentMethod: "COD",
        deliveryMethod:
          customer.deliveryMethod === "pickup" ? "Pickup" : "Delivery",
        items: cart.map((item) => ({
          product: item.id,
          quantity: item.quantity,
        })),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not place your order.");
    }

    const saved = data.order;

    // Convert the database order into the format used by the confirmation page.
    const order = {
      orderId: saved._id,
      customer: {
        name: saved.customerName,
        phone: saved.phone,
        address: saved.address,
        area: customer.area,
        deliveryMethod:
          saved.deliveryMethod === "Pickup" ? "pickup" : "delivery",
      },
      items: saved.items.map((item) => ({
        id: String(item.product),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        image: item.image,
      })),
      subtotal: saved.totalAmount,
      status: saved.status,
      createdAt: saved.createdAt,
    };

    setOrders((current) => [order, ...current]);

    // Refresh local stock display after the server reserves inventory.
    setProducts((current) =>
      current.map((product) => {
        const orderedItem = cart.find(
          (item) => String(item.id) === String(product.id)
        );

        return orderedItem
          ? {
              ...product,
              stock: Math.max(
                0,
                Number(product.stock ?? 0) - orderedItem.quantity
              ),
            }
          : product;
      })
    );

    setCart([]);
    setConfirmedOrder(order);
    setCheckoutOpen(false);
  } catch (error) {
    alert(error.message || "Could not place your order.");
  } finally {
    setOrderLoading(false);
  }
}


  // CUSTOMER ACCOUNT PAGE
  if (showAuth) {
    return (
      <div className="app checkout-page">
        <div className="checkout-container">
          <button className="checkout-back" type="button" onClick={() => setShowAuth(false)}>← Back to marketplace</button>
          <p className="eyebrow">YOUR BHEEMDATT MART ACCOUNT</p>
          <h1>{authMode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="seller-muted">Sign in to checkout and view your purchase history.</p>
          <form className="seller-form" onSubmit={submitAuth}>
            {authMode === "signup" && <label>Full name<input required maxLength="80" value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} placeholder="Your full name" /></label>}
            <label>Phone number<input required type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength="10" value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} placeholder="10-digit mobile number" /></label>
            <label>Password<input required type="password" minLength="8" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} placeholder="At least 8 characters" /></label>
            <button className="seller-primary-button" type="submit" disabled={authLoading}>{authLoading ? "Please wait..." : authMode === "signup" ? "Create account" : "Log in"}</button>
          </form>
          <p className="seller-note">{authMode === "signup" ? "Already have an account?" : "New to BheemdattMart?"} <button className="orders-link-button" type="button" onClick={() => setAuthMode(authMode === "signup" ? "login" : "signup")}>{authMode === "signup" ? "Log in" : "Create an account"}</button></p>
          <p className="checkout-note">Your account is securely authenticated by the BheemdattMart backend.</p>
        </div>
      </div>
    );
  }

  // ORDER CONFIRMATION PAGE
  if (confirmedOrder) {
    return (
      <div className="app checkout-page">
        <div className="checkout-container">
          <div className="order-confirmation">
            <div className="confirmation-icon">✓</div>

            <p className="eyebrow">ORDER SUCCESSFUL</p>

            <h1>Your order is confirmed!</h1>

            <p>
              Thank you, {confirmedOrder.customer.name}.
              Your order has been recorded successfully.
            </p>

            <div className="order-details">
              <div>
                <span>Order ID</span>
                <strong>{confirmedOrder.orderId}</strong>
              </div>

              <div>
                <span>Order status</span>
                <strong>{confirmedOrder.status}</strong>
              </div>

              <div>
                <span>Payment</span>
                <strong>Cash on Delivery</strong>
              </div>

              <div>
                <span>Total amount</span>
                <strong>
                  Rs. {confirmedOrder.subtotal.toLocaleString("en-IN")}
                </strong>
              </div>

              <div>
                <span>Fulfilment</span>
                <strong>
                  {confirmedOrder.customer.deliveryMethod === "delivery"
                    ? "Home Delivery"
                    : "Shop Pickup"}
                </strong>
              </div>
            </div>

            <h3>Ordered products</h3>

            {confirmedOrder.items.map((item) => (
              <div className="confirmation-item" key={item.id}>
                <span>
                  {item.name} × {item.quantity}
                </span>

                <strong>
                  Rs. {(item.price * item.quantity).toLocaleString("en-IN")}
                </strong>
              </div>
            ))}

            <p className="checkout-note">
              This is a demo order saved in your browser.
              Real shop notifications will be added with the backend.
            </p>

            <button
              className="checkout-button"
              onClick={() => {
                setConfirmedOrder(null);
                setShowOrders(false);
                setCustomer({
                  name: "",
                  phone: "",
                  address: "",
                  area: "Bhimdatta",
                  deliveryMethod: "delivery",
                  paymentMethod: "cod",
                });
              }}
            >
              Continue shopping
            </button>
            <button
              className="orders-link-button"
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                setShowOrders(true);
              }}
            >
              View my orders
            </button>
          </div>
        </div>
      </div>
    );
  }

  // MY ORDERS PAGE
  if (showOrders) {
    return (
      <div className="app checkout-page">
        <div className="checkout-container">
          <button
            className="checkout-back"
            type="button"
            onClick={() => setShowOrders(false)}
          >
            ← Back to marketplace
          </button>

          <p className="eyebrow">YOUR PURCHASE HISTORY</p>
          <h1>My orders</h1>
          {orderHistoryLoading && <p>Refreshing orders...</p>}
          <p className="orders-intro">Orders for {authUser?.name || "your account"}.</p>

          {orders.length === 0 ? (
            <div className="orders-empty">
              <h2>You haven't placed any orders yet.</h2>
              <p>Your future purchases will appear here.</p>
              <button
                className="checkout-button"
                type="button"
                onClick={() => setShowOrders(false)}
              >
                Explore products
              </button>
            </div>
          ) : (
            <div className="orders-list">
              {orders.map((order) => (
                <article className="saved-order-card" key={order.orderId}>
                  <div className="saved-order-heading">
                    <div>
                      <span>Order ID</span>
                      <strong>{order.orderId}</strong>
                    </div>
                    <span className="saved-order-status">{order.status}</span>
                  </div>

                  <p className="saved-order-date">
                    {new Date(order.createdAt).toLocaleString()}
                  </p>

                  <div className="tracking-section">
                    <h3>Order tracking</h3>
                    <div className="tracking-steps">
                      {orderStatuses.map((status, index) => {
                        const currentIndex = orderStatuses.indexOf(order.status);
                        const isComplete = currentIndex >= index;
                        return (
                          <div
                            className={`tracking-step ${isComplete ? "completed" : ""}`}
                            key={status}
                          >
                            <span className="tracking-step-dot">
                              {isComplete ? "✓" : index + 1}
                            </span>
                            <span className="tracking-step-label">{status}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="saved-order-items">
                    {order.items.map((item) => (
                      <div className="saved-order-item" key={`${order.orderId}-${item.id}`}>
                        <span>{item.name} × {item.quantity}</span>
                        <strong>Rs. {(item.price * item.quantity).toLocaleString("en-IN")}</strong>
                      </div>
                    ))}
                  </div>
<div className="saved-order-footer">
  <span>
    {order.customer.deliveryMethod === "delivery"
      ? "Home delivery"
      : "Shop pickup"}
  </span>

  <strong>
    Total: Rs. {order.subtotal.toLocaleString("en-IN")}
  </strong>
</div>

{["Pending", "Confirmed"].includes(order.status) && (
  <button
    className="seller-back-button"
    type="button"
    disabled={cancellingOrderId === order.orderId}
    onClick={() => cancelCustomerOrder(order.orderId)}
  >
    {cancellingOrderId === order.orderId
      ? "Cancelling..."
      : "Cancel Order"}
  </button>
)}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // SHOP REGISTRATION
  if (showRegister) {
    return (
      <div className="app checkout-page">
        <div className="checkout-container">
          <button className="checkout-back" type="button" onClick={() => setShowRegister(false)}>← Back to marketplace</button>
          <p className="eyebrow">JOIN BHEEMDATT MART</p>
          <h1>Register your shop</h1>
          <p className="seller-muted">Submit your shop details. You can list products after Admin approves your application.</p>
          <form className="seller-form" onSubmit={submitSellerApplication}>
            <label>Owner full name<input required maxLength="80" value={sellerForm.owner} onChange={(e) => setSellerForm({ ...sellerForm, owner: e.target.value })} placeholder="Your full name" /></label>
            <label>Shop name<input required maxLength="80" value={sellerForm.shop} onChange={(e) => setSellerForm({ ...sellerForm, shop: e.target.value })} placeholder="Your business name" /></label>
            <label>Phone number<input required type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength="10" value={sellerForm.phone} onChange={(e) => setSellerForm({ ...sellerForm, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} placeholder="10-digit mobile number" /></label>
            <label>Shop location / area<input required maxLength="120" value={sellerForm.area} onChange={(e) => setSellerForm({ ...sellerForm, area: e.target.value })} placeholder="e.g. Mahendranagar, Bhimdatta" /></label>
            <label>What does your shop sell?<textarea required rows="4" maxLength="500" value={sellerForm.description} onChange={(e) => setSellerForm({ ...sellerForm, description: e.target.value })} placeholder="Briefly describe your products or business" /></label>
            <button className="seller-primary-button" type="submit">Submit shop application</button>
          </form>
          <p className="seller-note">Application status will remain Pending until an Admin reviews your application.</p>
        </div>
      </div>
    );
  }

  // ADMIN DASHBOARD
  if (showAdmin && authUser?.role === "admin") {
    // These figures are calculated from the orders loaded from the admin MongoDB endpoint.
    const customerCount = new Set(orders.map((order) => order.customer?.phone || order.customer?.name).filter(Boolean)).size;
    const approvedSellers = sellers.filter((seller) => seller.status === "Approved").length;
    const pendingSellers = sellers.filter((seller) => seller.status === "Pending").length;
    const cancelledOrders = orders.filter((order) => order.status === "Cancelled");
    const activeOrders = orders.filter((order) => order.status !== "Cancelled" && order.status !== "Delivered");
    const completedOrders = orders.filter((order) => order.status === "Delivered");
    const totalRevenue = orders
      .filter((order) => order.status !== "Cancelled")
      .reduce((sum, order) => sum + Number(order.subtotal || 0), 0);
    const adminFilteredOrders = orders.filter((order) => {
      const term = adminOrderSearch.toLowerCase();
      const matchesSearch = `${order.orderId} ${order.customer?.name || ""} ${order.customer?.phone || ""} ${order.customer?.address || ""}`.toLowerCase().includes(term);
      const matchesStatus = adminOrderFilter === "All" || order.status === adminOrderFilter;
      return matchesSearch && matchesStatus;
    });

    return (
      <div className="app admin-page">
        <header className="admin-topbar">
          <a href="#admin" className="logo">BHEEMDATT<span>MART.</span></a>
          <div className="admin-top-actions"><span className="admin-mode-label">ADMIN CONTROL</span><button className="seller-back-button" onClick={() => setShowAdmin(false)}>← Back to marketplace</button></div>
        </header>
        <div className="admin-layout">
          <aside className="admin-sidebar">
            <p className="eyebrow">MARKETPLACE CONTROL</p>
            <h2>Admin panel</h2>
            <button className={adminTab === "overview" ? "admin-nav active" : "admin-nav"} onClick={() => setAdminTab("overview")}>▦ Overview</button>
            <button className={adminTab === "sellers" ? "admin-nav active" : "admin-nav"} onClick={() => setAdminTab("sellers")}>♙ Seller approval <span>{pendingSellers}</span></button>
            <button className={adminTab === "categories" ? "admin-nav active" : "admin-nav"} onClick={() => setAdminTab("categories")}>▤ Categories</button>
            <button className={adminTab === "orders" ? "admin-nav active" : "admin-nav"} onClick={() => setAdminTab("orders")}>▣ Orders <span>{orders.length}</span></button>
          </aside>

          <main className="admin-main">
            {adminTab === "overview" && <>
              <p className="eyebrow">MARKETPLACE SUMMARY</p><h1>Admin overview</h1>
              <p className="admin-muted">Monitor activity across the BheemdattMart marketplace.</p>
              <div className="admin-stat-grid">
                <article className="admin-stat"><span>Customers with orders</span><strong>{customerCount}</strong><small>Unique customers in MongoDB orders</small></article>
                <article className="admin-stat"><span>Approved sellers</span><strong>{approvedSellers}</strong><small>{pendingSellers} applications awaiting review</small></article>
                <article className="admin-stat"><span>Total orders</span><strong>{orders.length}</strong><small>All MongoDB orders, including cancelled</small></article>
                <article className="admin-stat"><span>Active orders</span><strong>{activeOrders.length}</strong><small>Not cancelled or delivered</small></article>
                <article className="admin-stat"><span>Cancelled orders</span><strong>{cancelledOrders.length}</strong><small>Excluded from order value</small></article>
                <article className="admin-stat"><span>Delivered orders</span><strong>{completedOrders.length}</strong><small>Successfully completed</small></article>
                <article className="admin-stat"><span>Net order value</span><strong>Rs. {totalRevenue.toLocaleString("en-IN")}</strong><small>Non-cancelled order value</small></article>
                <article className="admin-stat"><span>Products in catalogue</span><strong>{products.length}</strong><small>Current marketplace catalogue list</small></article>
              </div>
              <div className="admin-overview-grid">
                <section className="admin-panel"><div className="admin-panel-heading"><div><p className="eyebrow">SELLER REQUESTS</p><h2>Needs attention</h2></div><button className="seller-text-button" onClick={() => setAdminTab("sellers")}>Review all →</button></div>
                  {pendingSellers === 0 ? <p className="admin-empty">No pending seller applications.</p> : sellers.filter((seller) => seller.status === "Pending").map((seller) => <div className="admin-mini-row" key={seller.id}><div><strong>{seller.shop}</strong><span>{seller.owner} · {seller.area}</span></div><span className="admin-pending-pill">Pending</span></div>)}
                </section>
                <section className="admin-panel"><div className="admin-panel-heading"><div><p className="eyebrow">LATEST ACTIVITY</p><h2>Recent orders</h2></div><button className="seller-text-button" onClick={() => setAdminTab("orders")}>View all →</button></div>
                  {orders.length === 0 ? <p className="admin-empty">No orders recorded yet.</p> : orders.slice(0, 4).map((order) => <div className="admin-mini-row" key={order.orderId}><div><strong>{order.orderId}</strong><span>{order.customer?.name || "Customer"}</span></div><strong>Rs. {Number(order.subtotal || 0).toLocaleString("en-IN")}</strong></div>)}
                </section>
              </div>
            </>}

            {adminTab === "sellers" && <>
              <p className="eyebrow">SELLER ONBOARDING</p><h1>Seller applications</h1><p className="admin-muted">Review applications and approve or reject shops before they join the marketplace.</p>
              <div className="admin-filter-line"><span>{pendingSellers} pending · {approvedSellers} approved</span><button className="seller-text-button" type="button" onClick={loadSellerApplications}>Refresh applications ↻</button></div>
              {sellerLoading && <p className="admin-muted">Loading seller applications...</p>}
              {sellerError && <p className="admin-note">{sellerError}</p>}
              <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Shop / Owner</th><th>Contact</th><th>Area</th><th>Status</th><th>Actions</th></tr></thead><tbody>
                {!sellerLoading && sellers.length === 0 ? <tr><td colSpan="5">No seller applications found.</td></tr> : sellers.map((seller) => <tr key={seller.id}><td><strong>{seller.shop}</strong><small>{seller.owner}{seller.description ? ` · ${seller.description}` : ""}</small></td><td>{seller.phone}</td><td>{seller.area}</td><td><span className={`admin-status ${seller.status.toLowerCase()}`}>{seller.status}</span></td><td><div className="admin-actions">{seller.status !== "Approved" && <button className="admin-approve" onClick={() => updateSellerApproval(seller.id, "Approved")}>Approve</button>}{seller.status !== "Rejected" && <button className="admin-reject" onClick={() => updateSellerApproval(seller.id, "Rejected")}>Reject</button>}</div></td></tr>)}
              </tbody></table></div>
              <p className="admin-note">Applications submitted through Register your shop are stored in MongoDB. Approve or reject each application here.</p>
            </>}

            {adminTab === "categories" && <>
              <p className="eyebrow">PRODUCT ORGANISATION</p><h1>Category management</h1><p className="admin-muted">Create and maintain the categories customers use to browse products.</p>
              <form className="admin-add-category" onSubmit={addCategory}><input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Enter a category name" maxLength="35" required/><button className="admin-approve" type="submit">＋ Add category</button></form>
              <div className="admin-category-list">{categoriesList.map((item) => <article className="admin-category-row" key={item}><div><strong>{item}</strong><span>{products.filter((product) => product.category === item).length} products</span></div><div className="admin-actions"><button className="admin-reset" onClick={() => renameCategory(item)}>Edit name</button><button className="admin-reject" onClick={() => removeCategory(item)}>Delete</button></div></article>)}</div>
              <p className="admin-note">When you rename a category, existing products are updated automatically. A category cannot be deleted while products still use it.</p>
            </>}

            {adminTab === "orders" && <>
              <p className="eyebrow">MARKETPLACE OPERATIONS</p>
              <h1>Order management</h1>
              <p className="admin-muted">Review every customer order, inspect delivery details and manage order status.</p>
              <div className="admin-filter-line" style={{ gap: "12px", flexWrap: "wrap" }}>
                <input
                  className="admin-order-search"
                  style={{ flex: "1 1 260px", margin: 0 }}
                  value={adminOrderSearch}
                  onChange={(e) => setAdminOrderSearch(e.target.value)}
                  placeholder="Search order ID, customer, phone or address..."
                />
                <select
                  aria-label="Filter orders by status"
                  value={adminOrderFilter}
                  onChange={(e) => setAdminOrderFilter(e.target.value)}
                  style={{ minWidth: "180px", padding: "12px", borderRadius: "8px", border: "1px solid #d8d8d8", background: "white" }}
                >
                  {["All", "Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"].map((status) => (
                    <option key={status} value={status}>{status === "All" ? "All statuses" : status}</option>
                  ))}
                </select>
              </div>
              <div className="admin-filter-line">
                <span>{orders.length} total · {activeOrders.length} active · {cancelledOrders.length} cancelled</span>
                <button className="seller-text-button" type="button" onClick={() => setAdminOrderFilter("Cancelled")}>Show cancelled orders</button>
              </div>
              {adminFilteredOrders.length === 0 ? (
                <section className="admin-panel admin-empty">{orders.length ? "No orders match your search or status filter." : "No customer orders yet."}</section>
              ) : (
                <div className="admin-order-list">
                  {adminFilteredOrders.map((order) => {
                    const isCancelled = order.status === "Cancelled";
                    return (
                      <article
                        className="admin-order-card"
                        key={order.orderId}
                        style={isCancelled ? { border: "1px solid #d97757", background: "#fff8f5" } : undefined}
                      >
                        <div className="admin-order-head">
                          <div><span>ORDER ID</span><strong>{order.orderId}</strong></div>
                          <strong>Rs. {Number(order.subtotal || 0).toLocaleString("en-IN")}</strong>
                        </div>
                        <p><strong>{order.customer?.name || "Customer"}</strong> · {order.customer?.phone || "No phone"}</p>
                        <p className="admin-muted">{order.customer?.deliveryMethod === "pickup" ? "Shop pickup" : "Home delivery"}</p>
                        <div style={{ margin: "10px 0", padding: "12px", borderRadius: "8px", background: "rgba(0,0,0,0.035)" }}>
                          <strong>Full address</strong>
                          <p style={{ margin: "5px 0 0" }}>{order.customer?.address || "No address recorded"}</p>
                        </div>
                        <div className="admin-order-items">
                          {(order.items || []).map((item) => (
                            <span key={`${order.orderId}-${item.id}`}>{item.name} × {item.quantity} · Rs. {Number(item.price || 0).toLocaleString("en-IN")} each</span>
                          ))}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginTop: "14px" }}>
                          <strong style={isCancelled ? { color: "#b42318" } : undefined}>
                            {isCancelled ? "CANCELLED — LOCKED" : `Status: ${order.status}`}
                          </strong>
                          {isCancelled ? (
                            <span style={{ padding: "7px 11px", borderRadius: "999px", background: "#fee4df", color: "#9b251b", fontWeight: 700 }}>Cancelled · Cannot be reopened</span>
                          ) : (
                            <label className="admin-status-control">Update status
                              <select value={order.status} onChange={(e) => updateAdminOrderStatus(order.orderId, e.target.value)}>
                                {orderStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                              </select>
                            </label>
                          )}
                        </div>
                        <small className="admin-order-date">Placed {order.createdAt ? new Date(order.createdAt).toLocaleString() : "Date unavailable"}</small>
                      </article>
                    );
                  })}
                </div>
              )}
            </>}
          </main>
        </div>
      </div>
    );
  }

  // SELLER DASHBOARD: only authenticated, approved sellers can open it.
  if (showSeller && authUser?.role === "seller") {
    const revenue = orders.reduce((sum, order) => sum + Number(order.subtotal || 0), 0);
    const pendingOrders = orders.filter((order) => order.status !== "Delivered").length;
    const totalStock = products.reduce((sum, product) => sum + Number(product.stock ?? 0), 0);

    return (
      <div className="app seller-page">
        <header className="seller-topbar">
          <a href="#seller" className="logo">BHEEMDATT<span>MART.</span></a>
          <div><span className="seller-mode-label">SELLER PANEL</span><button className="seller-back-button" onClick={() => { cancelEditProduct(); setShowSeller(false); }}>← Back to marketplace</button></div>
        </header>
        <div className="seller-layout">
          <aside className="seller-sidebar">
            <p className="eyebrow">MY SHOP</p>
            <h2>Seller dashboard</h2>
            <button className={sellerTab === "overview" ? "seller-nav active" : "seller-nav"} onClick={() => { cancelEditProduct(); setSellerTab("overview"); }}>Overview</button>
            <button className={sellerTab === "products" ? "seller-nav active" : "seller-nav"} onClick={() => { cancelEditProduct(); setSellerTab("products"); }}>Products ({sellerProducts.length})</button>
            <button className={sellerTab === "add" ? "seller-nav active" : "seller-nav"} onClick={() => { cancelEditProduct(); setSellerTab("add"); }}>＋ Add product</button>
            <button className={sellerTab === "orders" ? "seller-nav active" : "seller-nav"} onClick={() => { cancelEditProduct(); setSellerTab("orders"); }}>Orders ({orders.length})</button>
          </aside>
          <main className="seller-main">
            {sellerTab === "overview" && <>
              <p className="eyebrow">SHOP PERFORMANCE</p><h1>Overview</h1><p className="seller-muted">A quick look at your demo shop activity.</p>
              <div className="seller-stat-grid">
                <article className="seller-stat"><span>Total orders</span><strong>{orders.length}</strong><small>Orders placed by customers</small></article>
                <article className="seller-stat"><span>Sales value</span><strong>Rs. {revenue.toLocaleString("en-IN")}</strong><small>Value of recorded orders</small></article>
                <article className="seller-stat"><span>Products</span><strong>{sellerProducts.length}</strong><small>Saved in MongoDB</small></article>
                <article className="seller-stat"><span>Pending orders</span><strong>{pendingOrders}</strong><small>Not yet delivered</small></article>
              </div>
              <section className="seller-panel"><div className="seller-panel-heading"><div><p className="eyebrow">LATEST ACTIVITY</p><h2>Recent orders</h2></div><button className="seller-text-button" onClick={() => setSellerTab("orders")}>View all →</button></div>
                {orders.length === 0 ? <p className="seller-empty">No orders yet. Customer orders will appear here.</p> : orders.slice(0, 5).map((order) => <div className="seller-order-row" key={order.orderId}><div><strong>{order.orderId}</strong><span>{order.customer?.name || "Customer"}</span></div><span className="seller-status-pill">{order.status}</span><strong>Rs. {Number(order.subtotal).toLocaleString("en-IN")}</strong></div>)}
              </section>
              <p className="seller-note">Your product listings are saved in MongoDB. Order management will be connected separately.</p>
            </>}

            {sellerTab === "products" && <>
              <div className="seller-page-heading">
                <div>
                  <p className="eyebrow">YOUR CATALOGUE</p>
                  <h1>Manage products</h1>
                  <p className="seller-muted">Edit product details or remove a listing from your shop.</p>
                </div>
                <button className="seller-primary-button" type="button" onClick={() => { cancelEditProduct(); setSellerTab("add"); }}>＋ Add product</button>
              </div>

              <div className="seller-product-list">
                {productLoading && sellerProducts.length === 0 ? <p className="seller-empty">Loading your products...</p> : sellerProducts.length === 0 ? <p className="seller-empty">You have not added any products yet.</p> : sellerProducts.map((product) => (
                  <article className="seller-product-row" key={product.id}>
                    <img src={product.image} alt={product.name}/>
                    <div className="seller-product-info">
                      <strong>{product.name}</strong>
                      <span>{product.category} · {product.shop}</span>
                      <span>Price: Rs. {Number(product.price).toLocaleString("en-IN")} · Stock: {product.stock ?? 0}</span>
                    </div>
                    <div className="admin-actions">
                      <button className="seller-primary-button" type="button" onClick={() => startEditProduct(product)}>Edit</button>
                      <button className="seller-delete-button" type="button" onClick={() => deleteProduct(product.id)}>Delete</button>
                    </div>
                  </article>
                ))}
              </div>

              {editingProductId !== null && <section className="seller-panel" style={{ marginTop: "24px" }}>
                <div className="seller-panel-heading">
                  <div><p className="eyebrow">PRODUCT DETAILS</p><h2>Edit product</h2></div>
                </div>
                <form className="seller-form" onSubmit={saveProductEdit}>
                  <label>Product name
                    <input required maxLength="120" value={editProductForm.name} onChange={(e) => setEditProductForm({ ...editProductForm, name: e.target.value })}/>
                  </label>
                  <label>Description
                    <textarea rows="3" maxLength="1000" value={editProductForm.description} onChange={(e) => setEditProductForm({ ...editProductForm, description: e.target.value })} placeholder="Describe your product"/>
                  </label>
                  <div className="seller-form-grid">
                    <label>Category
                      <select value={editProductForm.category} onChange={(e) => setEditProductForm({ ...editProductForm, category: e.target.value })}>
                        {categoriesList.map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </label>
                    <label>Selling price (Rs.)
                      <input type="number" min="1" required value={editProductForm.price} onChange={(e) => setEditProductForm({ ...editProductForm, price: e.target.value })}/>
                    </label>
                  </div>
                  <div className="seller-form-grid">
                    <label>Old price (Rs.)
                      <input type="number" min="0" value={editProductForm.oldPrice} onChange={(e) => setEditProductForm({ ...editProductForm, oldPrice: e.target.value })}/>
                    </label>
                    <label>Available stock
                      <input type="number" min="0" step="1" required value={editProductForm.stock} onChange={(e) => setEditProductForm({ ...editProductForm, stock: e.target.value })}/>
                    </label>
                  </div>
                  <label>Image URL
                    <input type="url" value={editProductForm.image} onChange={(e) => setEditProductForm({ ...editProductForm, image: e.target.value })} placeholder="https://..."/>
                  </label>
                  <div className="admin-actions">
                    <button className="seller-primary-button" type="submit" disabled={productLoading}>{productLoading ? "Saving..." : "Save changes"}</button>
                    <button className="seller-back-button" type="button" onClick={cancelEditProduct}>Cancel</button>
                  </div>
                </form>
              </section>}
            </>}
            {sellerTab === "add" && <>
              <p className="eyebrow">GROW YOUR CATALOGUE</p><h1>Add a product</h1><p className="seller-muted">Fill in the details to list a product in the marketplace.</p>
              <form className="seller-form" onSubmit={handleProductSubmit}>
                <label>Product name<input required value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} placeholder="e.g. Bluetooth speaker"/></label>
                <label>Description<textarea rows="3" maxLength="1000" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} placeholder="Describe your product"/></label>
                <div className="seller-form-grid"><label>Category<select value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}>{categoriesList.map((item) => <option key={item}>{item}</option>)}</select></label><label>Shop name<input required value={productForm.shop} onChange={(e) => setProductForm({ ...productForm, shop: e.target.value })}/></label></div>
                <div className="seller-form-grid"><label>Selling price (Rs.)<input type="number" min="1" required value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} placeholder="1500"/></label><label>Old price (Rs.)<input type="number" min="0" value={productForm.oldPrice} onChange={(e) => setProductForm({ ...productForm, oldPrice: e.target.value })} placeholder="Optional"/></label></div>
                <div className="seller-form-grid"><label>Available stock<input type="number" min="0" required value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}/></label><label>Image URL<input type="url" value={productForm.image} onChange={(e) => setProductForm({ ...productForm, image: e.target.value })} placeholder="https://..."/></label></div>
                <button className="seller-primary-button" type="submit">Save product to marketplace</button>
              </form>
            </>}

            {sellerTab === "orders" && <>
              <p className="eyebrow">CUSTOMER PURCHASES</p><h1>Manage orders</h1><p className="seller-muted">Update order status. Customers will see the same status in My Orders.</p>
              {orderHistoryLoading && <p>Loading orders...</p>}
              {orders.length === 0 ? <section className="seller-panel seller-empty">No customer orders yet.</section> : <div className="seller-order-list">{orders.map((order) => <article className="seller-order-card" key={order.orderId}><div className="seller-order-card-head"><div><span>ORDER ID</span><strong>{order.orderId}</strong></div><strong>Rs. {Number(order.subtotal).toLocaleString("en-IN")}</strong></div><p><strong>{order.customer?.name || "Customer"}</strong> · {order.customer?.phone || "No phone"}</p><p className="seller-muted">{order.customer?.deliveryMethod === "pickup" ? "Shop pickup" : "Home delivery"} · {order.customer?.address || order.customer?.area || "Address not provided"}</p><div className="seller-order-items">{(order.items || []).map((item) => <span key={`${order.orderId}-${item.id}`}>{item.name} × {item.quantity}</span>)}</div><label className="seller-status-control">Update status<select value={order.status} onChange={(e) => updateSellerOrderStatus(order.orderId, e.target.value)}>{orderStatuses.map((status) => <option key={status}>{status}</option>)}</select></label></article>)}</div>}
            </>}
          </main>
        </div>
      </div>
    );
  }

  // CHECKOUT PAGE
  if (checkoutOpen) {
    return (
      <div className="app checkout-page">
        <div className="checkout-container">
          <button
            className="checkout-back"
            type="button"
            onClick={() => setCheckoutOpen(false)}
          >
            ← Back to marketplace
          </button>

          <p className="eyebrow">COMPLETE YOUR PURCHASE</p>

          <h1>Checkout</h1>

          <form onSubmit={placeOrder}>
            <div className="checkout-layout">
              <div className="checkout-form">
                <section className="checkout-section">
                  <h2>Customer information</h2>

                  <label htmlFor="customer-name">
                    Full name
                  </label>

                  <input
                    id="customer-name"
                    type="text"
                    name="name"
                    value={customer.name}
                    onChange={handleCustomerChange}
                    placeholder="Enter your full name"
                    required
                  />

                  <label htmlFor="customer-phone">
                    Phone number
                  </label>

                  <input
                    id="customer-phone"
                    type="tel"
                    name="phone"
                    value={customer.phone}
                    onChange={handleCustomerChange}
                    placeholder="10-digit mobile number"
                    pattern="[0-9]{10}"
                    maxLength="10"
                    title="Enter a valid 10-digit phone number"
                    required
                  />
                </section>

                <section className="checkout-section">
                  <h2>Delivery information</h2>

                  <label>Choose fulfilment method</label>

                  <div className="checkout-options">
                    <label className="checkout-option">
                      <input
                        type="radio"
                        name="deliveryMethod"
                        value="delivery"
                        checked={customer.deliveryMethod === "delivery"}
                        onChange={handleCustomerChange}
                      />
                      Home delivery
                    </label>

                    <label className="checkout-option">
                      <input
                        type="radio"
                        name="deliveryMethod"
                        value="pickup"
                        checked={customer.deliveryMethod === "pickup"}
                        onChange={handleCustomerChange}
                      />
                      Shop pickup
                    </label>
                  </div>

                  {customer.deliveryMethod === "delivery" && (
                    <>
                      <label htmlFor="customer-area">
                        City / Area
                      </label>

                      <input
                        id="customer-area"
                        type="text"
                        name="area"
                        value={customer.area}
                        onChange={handleCustomerChange}
                        required
                      />

                      <label htmlFor="customer-address">
                        Full delivery address
                      </label>

                      <textarea
                        id="customer-address"
                        name="address"
                        value={customer.address}
                        onChange={handleCustomerChange}
                        placeholder="Ward number, street, nearby landmark..."
                        rows="4"
                        required
                      />
                    </>
                  )}
                </section>

                <section className="checkout-section">
                  <h2>Payment method</h2>

                  <label className="checkout-option">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cod"
                      checked={customer.paymentMethod === "cod"}
                      onChange={handleCustomerChange}
                    />
                    Cash on Delivery
                  </label>

                  <p className="checkout-note">
                    Pay when your order is delivered or collected.
                  </p>
                </section>
              </div>

              <aside className="checkout-summary">
                <h2>Your order</h2>

                {cart.map((item) => (
                  <div className="checkout-product" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <p>
                        Quantity: {item.quantity}
                      </p>
                    </div>

                    <strong>
                      Rs. {(item.price * item.quantity).toLocaleString("en-IN")}
                    </strong>
                  </div>
                ))}

                <div className="checkout-total">
                  <span>Subtotal</span>
                  <strong>
                    Rs. {subtotal.toLocaleString("en-IN")}
                  </strong>
                </div>

                <p className="checkout-note">
                  Delivery charges are not included in this prototype.
                </p>

                <button
                  className="checkout-button"
                  type="submit"
                  disabled={cart.length === 0}
                >
                  {orderLoading ? "Placing order..." : "Place order"}
                </button>
              </aside>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // MAIN MARKETPLACE
  return (
    <div className="app">
      <div className="announcement">
        <span>YOUR CITY. YOUR SHOPS. YOUR MARKETPLACE.</span>
        <span>Serving Bhimdatta, Nepal ↗</span>
      </div>

      <header className="navbar">
        <a href="#" className="logo">
          BHEEMDATT<span>MART.</span>
        </a>

        <nav>
          <a href="#home">Home</a>
          <a href="#categories">Categories</a>
          <a href="#products">Explore products</a>
          <button className="nav-orders-button" type="button" onClick={() => authUser ? setShowOrders(true) : (setAuthMode("login"), setShowAuth(true))}>
            My Orders ({authUser ? orders.filter((order) => order.customer?.phone === authUser.phone).length : 0})
          </button>
          {authUser ? <button className="nav-orders-button" type="button" onClick={logoutCustomer}>Hi, {authUser.name.split(" ")[0]} · Log out</button> : <button className="nav-orders-button" type="button" onClick={() => { setAuthMode("signup"); setShowAuth(true); }}>Login / Sign up</button>}
          <button className="nav-orders-button" type="button" onClick={() => setShowRegister(true)}>
            Register your shop
          </button>
          {authUser?.role === "seller" && <button className="nav-orders-button" type="button" onClick={() => { cancelEditProduct(); setShowSeller(true); setSellerTab("overview"); }}>
            Seller dashboard
          </button>}
          {authUser?.role === "admin" && <button className="nav-orders-button" type="button" onClick={() => { setShowAdmin(true); setAdminTab("overview"); }}>
            Admin dashboard
          </button>}
        </nav>

        <button
          className="cart-button"
          onClick={() => setCartOpen(true)}
        >
          Bag ({cartCount})
        </button>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <p className="eyebrow">THE LOCAL MARKETPLACE · EST. 2026</p>

            <h1>
              Your city.
              <br />
              Your <span>market.</span>
              <br />
              All in one place.
            </h1>

            <p className="hero-description">
              Discover local shops, explore everyday essentials,
              and bring Bhimdatta's marketplace closer to you.
            </p>

            <a href="#products" className="hero-button">
              Explore the marketplace <span>↗</span>
            </a>

            <div className="hero-note">
              <span className="live-dot"></span>
              MADE FOR BHIMDATTA, NEPAL
            </div>
          </div>

          <div className="hero-visual">
            <img
              src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1100"
              alt="Modern shopping store"
            />

            <div className="hero-sticker">
              <span>LOCAL</span>
              <strong>LOVE.</strong>
              <span>SHOP LOCAL ↗</span>
            </div>

            <div className="hero-image-caption">
              DISCOVER SOMETHING GOOD.
            </div>
          </div>
        </section>

        <section className="categories-section" id="categories">
          <div className="section-heading">
            <div>
              <p className="eyebrow">FIND YOUR FAVOURITES</p>
              <h2>Explore categories<span>.</span></h2>
            </div>

            <p>Good things are closer than you think.</p>
          </div>

          <div className="category-list">
            {["All", ...categoriesList].map((item) => (
              <button
                key={item}
                className={category === item ? "category active" : "category"}
                onClick={() => setCategory(item)}
              >
                {item}
                <span>↗</span>
              </button>
            ))}
          </div>
        </section>

        <section className="products-section" id="products">
          <div className="section-heading">
            <div>
              <p className="eyebrow">HANDPICKED FOR YOU</p>
              <h2>Worth a look<span>.</span></h2>
            </div>

            <input
              className="search-input"
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="product-grid">
            {filteredProducts.map((product) => (
              <article className="product-card" key={product.id}>
                <div className="product-image">
                  <img src={product.image} alt={product.name} />
                  <span className="product-tag">LOCAL FIND</span>
                  {Number(product.stock ?? 0) <= 0 && <span className="product-tag">SOLD OUT</span>}
                </div>

                <div className="product-info">
                  <p className="product-shop">{product.shop}</p>
                  <h3>{product.name}</h3>
                  <small className="product-stock-label">{Number(product.stock ?? 0) > 0 ? `${product.stock} in stock` : "Currently unavailable"}</small>

                  <div className="product-bottom">
                    <div>
                      <strong>
                        Rs. {product.price.toLocaleString("en-IN")}
                      </strong>
                      <del>
                        Rs. {product.oldPrice.toLocaleString("en-IN")}
                      </del>
                    </div>

                    <button
  className="add-button"
  type="button"
  onClick={() => addToCart(product)}
  disabled={Number(product.stock ?? 0) <= 0 || orderLoading}
>
  {Number(product.stock ?? 0) > 0 ? "+ Add" : "Sold out"}
</button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {filteredProducts.length === 0 && (
            <p className="empty-message">
              No products found. Try another search.
            </p>
          )}
        </section>
      </main>

      <footer>
        <a href="#" className="logo">
          BHEEMDATT<span>MART.</span>
        </a>

        <p>Supporting local. Connecting everyone.</p>

        <span>© 2026 BheemdattMart</span>
      </footer>

      {/* SHOPPING BAG DRAWER */}

      {cartOpen && (
        <div
          className="cart-overlay"
          onClick={() => setCartOpen(false)}
        >
          <aside
            className="cart-drawer"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cart-header">
              <div>
                <p className="eyebrow">YOUR SELECTION</p>
                <h2>Your bag ({cartCount})</h2>
              </div>

              <button
                className="cart-close"
                onClick={() => setCartOpen(false)}
              >
                ✕
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="cart-empty">
                <div className="empty-icon">🛍</div>
                <h3>Your bag is empty.</h3>
                <p>Discover something good in our marketplace.</p>

                <button
                  className="continue-button"
                  onClick={() => setCartOpen(false)}
                >
                  Explore products ↗
                </button>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div className="cart-item" key={item.id}>
                      <img src={item.image} alt={item.name} />

                      <div className="cart-item-details">
                        <p>{item.shop}</p>
                        <h3>{item.name}</h3>

                        <strong>
                          Rs. {(item.price * item.quantity).toLocaleString("en-IN")}
                        </strong>

                        <div className="quantity-control">
                          <button
                            onClick={() => updateQuantity(item.id, -1)}
                          >
                            −
                          </button>

                          <span>{item.quantity}</span>

                          <button
                            onClick={() => updateQuantity(item.id, 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <button
                        className="remove-item"
                        onClick={() => removeFromCart(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <div className="cart-summary">
                  <div className="subtotal-row">
                    <span>Subtotal</span>
                    <strong>
                      Rs. {subtotal.toLocaleString("en-IN")}
                    </strong>
                  </div>

                  <p>Delivery charges calculated at checkout.</p>

                  <button
                    className="checkout-button"
                    onClick={openCheckout}
                  >
                    Continue to checkout ↗
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default App;

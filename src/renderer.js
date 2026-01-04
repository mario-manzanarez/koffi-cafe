const APP_PASSWORD = 'koffi_pass';

function authenticateAndStart() {
    const enteredPassword = prompt('Por favor, introduce la contraseña para acceder:', '');

    if (enteredPassword === APP_PASSWORD) {
        document.getElementById('app-content').style.display = 'block';
        initApp();
    } else if (enteredPassword !== null) {
        alert('Contraseña incorrecta. Inténtalo de nuevo.');
        authenticateAndStart();
    } else {
        document.body.innerHTML = `<div style="text-align: center; padding-top: 50px; font-family: sans-serif; color: #ffcdd2;"><h1>Acceso Denegado</h1><p>No has introducido la contraseña.</p></div>`;
    }
}

// Estado de la aplicación
let appData = {
    inventory: [],
    sales: [],
    purchases: []
};

let currentCart = [];
let currentPurchaseCart = [];
let editingItemId = null;
let currentInventoryFilter = 'all';
let currentSalesFilter = 'all';

// Inicializar la aplicación
async function initApp() {
    try {
        const data = localStorage.getItem('koffi-data');
        appData = data ? JSON.parse(data) : { inventory: [], sales: [], purchases: [] };

        if (!appData.inventory) appData.inventory = [];
        if (!appData.sales) appData.sales = [];
        if (!appData.purchases) appData.purchases = [];
        
        renderInventory();
        renderProductsForSale();
        renderSalesHistory();
        updateDailyStats();
        setDefaultDateFilters();
    } catch (error) {
        console.error('Error initializing app:', error);
    }
}

// Guardar datos
async function saveData() {
    try {
        localStorage.setItem('koffi-data', JSON.stringify(appData));
    } catch (error) {
        console.error('Error saving data:', error);
        alert('Error al guardar los datos');
    }
}

// Navegación entre vistas
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const viewName = btn.dataset.view;
        
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        document.getElementById(`${viewName}-view`).classList.add('active');
        
        if (viewName === 'sales') {
            renderProductsForSale();
            renderSalesHistory();
            updateDailyStats();
        } else if (viewName === 'purchases') {
            renderPurchaseProducts();
            renderPurchasesHistory();
        } else if (viewName === 'reports') {
            renderReports();
        } else if (viewName === 'inventory') {
            renderInventory();
        }
    });
});

// ===================
// GESTIÓN DE DATOS (BACKUP)
// ===================

const exportBtn = document.getElementById('export-data-btn');
const importInput = document.getElementById('import-data-input');

exportBtn.addEventListener('click', () => {
    const dataStr = JSON.stringify(appData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    const date = new Date();
    const dateStr = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    link.download = `koffi-backup-${dateStr}.json`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    alert('¡Copia de seguridad generada! Revisa tus descargas.');
});

importInput.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (!confirm('¿Estás seguro de que quieres sobreescribir todos los datos con este archivo? Esta acción no se puede deshacer.')) {
        importInput.value = ''; // Reset input
        return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const importedData = JSON.parse(e.target.result);
            
            // Validación simple de la data importada
            if (importedData && typeof importedData.inventory !== 'undefined' && typeof importedData.sales !== 'undefined') {
                appData = importedData;
                await saveData();
                alert('Datos importados con éxito. La aplicación se recargará.');
                location.reload();
            } else {
                throw new Error('El archivo no tiene el formato esperado.');
            }
        } catch (error) {
            console.error('Error al importar:', error);
            alert('Error al importar el archivo. Asegúrate de que es un backup válido de Koffi Cafe.');
        } finally {
            importInput.value = ''; // Reset input
        }
    };
    reader.readAsText(file);
});

// ===================
// INVENTARIO
// ===================

const addItemBtn = document.getElementById('add-item-btn');
const itemModal = document.getElementById('item-modal');
const itemForm = document.getElementById('item-form');
const cancelBtn = document.getElementById('cancel-btn');

addItemBtn.addEventListener('click', () => {
    editingItemId = null;
    itemForm.reset();
    document.getElementById('modal-title').textContent = 'Nuevo Producto';
    itemModal.classList.add('active');
});

cancelBtn.addEventListener('click', () => {
    itemModal.classList.remove('active');
});

itemForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const itemData = {
        id: editingItemId || Date.now().toString(),
        name: document.getElementById('item-name').value,
        quantity: parseInt(document.getElementById('item-quantity').value),
        price: parseFloat(document.getElementById('item-price').value),
        category: document.getElementById('item-category').value,
        minStock: parseInt(document.getElementById('item-min-stock').value) || 5
    };
    
    if (editingItemId) {
        const index = appData.inventory.findIndex(item => item.id === editingItemId);
        appData.inventory[index] = itemData;
    } else {
        appData.inventory.push(itemData);
    }
    
    await saveData();
    renderInventory();
    renderProductsForSale();
    renderPurchaseProducts();
    itemModal.classList.remove('active');
});

// Filtros de inventario
document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn[data-filter]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentInventoryFilter = btn.dataset.filter;
        renderInventory();
    });
});

function renderInventory() {
    const inventoryList = document.getElementById('inventory-list');
    const lowStockAlerts = document.getElementById('low-stock-alerts');
    
    // Filtrar productos
    let filteredInventory = appData.inventory;
    if (currentInventoryFilter !== 'all') {
        filteredInventory = appData.inventory.filter(item => item.category === currentInventoryFilter);
    }
    
    // Mostrar alertas de stock bajo
    const lowStockItems = appData.inventory.filter(item => item.quantity <= item.minStock);
    if (lowStockItems.length > 0) {
        lowStockAlerts.innerHTML = `
            <div class="alert">
                <div class="alert-icon">⚠️</div>
                <div class="alert-content">
                    <h4>Stock Bajo Detectado</h4>
                    <div class="alert-items">
                        ${lowStockItems.map(item => `${item.name} (${item.quantity} restantes)`).join(', ')}
                    </div>
                </div>
            </div>
        `;
    } else {
        lowStockAlerts.innerHTML = '';
    }
    
    if (filteredInventory.length === 0) {
        inventoryList.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem; grid-column: 1/-1;">No hay productos en esta categoría</p>';
        return;
    }
    
    inventoryList.innerHTML = filteredInventory.map(item => {
        const isLowStock = item.quantity <= item.minStock;
        return `
            <div class="inventory-item ${isLowStock ? 'low-stock' : ''}">
                <div class="item-header">
                    <span class="item-name">${item.name}</span>
                    <span class="item-category">${getCategoryIcon(item.category)} ${item.category}</span>
                </div>
                <div class="item-details">
                    <div class="item-detail">
                        <span>Stock:</span>
                        <strong class="${isLowStock ? 'stock-warning' : ''}">${item.quantity} ${isLowStock ? '⚠️' : ''}</strong>
                    </div>
                    <div class="item-detail">
                        <span>Precio:</span>
                        <strong>$${item.price.toFixed(2)}</strong>
                    </div>
                    <div class="item-detail">
                        <span>Stock Mínimo:</span>
                        <strong>${item.minStock}</strong>
                    </div>
                </div>
                <div class="item-actions">
                    <button class="btn-small btn-edit" onclick="editItem('${item.id}')">✏️ Editar</button>
                    <button class="btn-small btn-delete" onclick="deleteItem('${item.id}')">🗑️ Eliminar</button>
                </div>
            </div>
        `;
    }).join('');
}

function getCategoryIcon(category) {
    const icons = {
        'bebidas': '☕',
        'alimentos': '🍰',
        'insumos': '📦',
        'otros': '🔧'
    };
    return icons[category] || '📌';
}

window.editItem = (id) => {
    const item = appData.inventory.find(i => i.id === id);
    if (!item) return;
    
    editingItemId = id;
    document.getElementById('item-id').value = id;
    document.getElementById('item-name').value = item.name;
    document.getElementById('item-quantity').value = item.quantity;
    document.getElementById('item-price').value = item.price;
    document.getElementById('item-category').value = item.category;
    document.getElementById('item-min-stock').value = item.minStock || 5;
    document.getElementById('modal-title').textContent = 'Editar Producto';
    itemModal.classList.add('active');
};

window.deleteItem = async (id) => {
    if (!confirm('¿Estás seguro de eliminar este producto?')) return;
    
    appData.inventory = appData.inventory.filter(item => item.id !== id);
    await saveData();
    renderInventory();
    renderProductsForSale();
    renderPurchaseProducts();
};

// ===================
// COMPRAS
// ===================

const purchaseSearch = document.getElementById('purchase-search');
const completePurchaseBtn = document.getElementById('complete-purchase-btn');

purchaseSearch.addEventListener('input', (e) => {
    renderPurchaseProducts(e.target.value.toLowerCase());
});

function renderPurchaseProducts(searchTerm = '') {
    const productsList = document.getElementById('purchase-products-list');
    
    const filteredProducts = appData.inventory.filter(item => 
        item.name.toLowerCase().includes(searchTerm)
    );
    
    if (filteredProducts.length === 0) {
        productsList.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem; grid-column: 1/-1;">No hay productos disponibles</p>';
        return;
    }
    
    productsList.innerHTML = filteredProducts.map(item => {
        const lowStock = item.quantity <= item.minStock;
        
        return `
            <div class="product-card ${lowStock ? 'low-stock' : ''}" 
                 onclick="addToPurchaseCart('${item.id}')">
                <div class="product-name">${item.name}</div>
                <div class="product-stock">${lowStock ? '⚠️ ' : ''}Stock: ${item.quantity}</div>
            </div>
        `;
    }).join('');
}

window.addToPurchaseCart = (itemId) => {
    const item = appData.inventory.find(i => i.id === itemId);
    if (!item) return;
    
    const cartItem = currentPurchaseCart.find(ci => ci.id === itemId);
    
    if (cartItem) {
        cartItem.quantity++;
    } else {
        currentPurchaseCart.push({
            id: item.id,
            name: item.name,
            quantity: 1
        });
    }
    
    renderPurchaseCart();
};

function renderPurchaseCart() {
    const cartItems = document.getElementById('purchase-cart-items');
    const completePurchaseBtn = document.getElementById('complete-purchase-btn');
    
    if (currentPurchaseCart.length === 0) {
        cartItems.innerHTML = '<p class="empty-cart">Sin productos agregados</p>';
        completePurchaseBtn.disabled = true;
        return;
    }
    
    cartItems.innerHTML = currentPurchaseCart.map(item => `
        <div class="cart-item">
            <div class="cart-item-info">
                <div class="cart-item-name">${item.name}</div>
                <div class="cart-item-details">Agregar al inventario: ${item.quantity} unidades</div>
            </div>
            <div class="cart-item-controls">
                <div class="quantity-control">
                    <button class="quantity-btn" onclick="updatePurchaseQuantity('${item.id}', -1)">-</button>
                    <span style="color: #F5E6D3; font-weight: 600;">${item.quantity}</span>
                    <button class="quantity-btn" onclick="updatePurchaseQuantity('${item.id}', 1)">+</button>
                </div>
                <button class="cart-item-remove" onclick="removeFromPurchaseCart('${item.id}')">×</button>
            </div>
        </div>
    `).join('');
    
    completePurchaseBtn.disabled = false;
}

window.updatePurchaseQuantity = (itemId, change) => {
    const cartItem = currentPurchaseCart.find(ci => ci.id === itemId);
    if (!cartItem) return;
    
    const newQuantity = cartItem.quantity + change;
    
    if (newQuantity <= 0) {
        removeFromPurchaseCart(itemId);
        return;
    }
    
    cartItem.quantity = newQuantity;
    renderPurchaseCart();
};

window.removeFromPurchaseCart = (itemId) => {
    currentPurchaseCart = currentPurchaseCart.filter(item => item.id !== itemId);
    renderPurchaseCart();
};

completePurchaseBtn.addEventListener('click', async () => {
    if (currentPurchaseCart.length === 0) return;
    
    // Actualizar inventario
    currentPurchaseCart.forEach(cartItem => {
        const inventoryItem = appData.inventory.find(i => i.id === cartItem.id);
        if (inventoryItem) {
            inventoryItem.quantity += cartItem.quantity;
        }
    });
    
    // Registrar compra
    const purchase = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        items: [...currentPurchaseCart]
    };
    
    appData.purchases.push(purchase);
    
    await saveData();
    
    // Limpiar carrito
    currentPurchaseCart = [];
    renderPurchaseCart();
    renderPurchaseProducts();
    renderInventory();
    renderPurchasesHistory();
    
    alert(`Compra registrada exitosamente. Se agregaron ${purchase.items.reduce((sum, i) => sum + i.quantity, 0)} unidades al inventario.`);
});

function renderPurchasesHistory() {
    const historyList = document.getElementById('purchases-history-list');
    
    const recentPurchases = [...appData.purchases].reverse().slice(0, 10);
    
    if (recentPurchases.length === 0) {
        historyList.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem;">No hay compras registradas</p>';
        return;
    }
    
    historyList.innerHTML = recentPurchases.map(purchase => {
        const date = new Date(purchase.date);
        const dateStr = date.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const timeStr = date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        const totalItems = purchase.items.reduce((sum, item) => sum + item.quantity, 0);
        
        return `
            <div class="sale-item">
                <div class="sale-header">
                    <span class="sale-time">${dateStr} - ${timeStr}</span>
                    <span class="sale-total">+${totalItems} unidades</span>
                </div>
                <div class="sale-items">
                    ${purchase.items.map(item => `${item.name} (+${item.quantity})`).join(', ')}
                </div>
            </div>
        `;
    }).join('');
}

// ===================
// VENTAS
// ===================

const productSearch = document.getElementById('product-search');
const completeSaleBtn = document.getElementById('complete-sale-btn');

productSearch.addEventListener('input', (e) => {
    renderProductsForSale(e.target.value.toLowerCase());
});

// Filtros de ventas
document.querySelectorAll('.filter-btn[data-filter-sale]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn[data-filter-sale]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentSalesFilter = btn.dataset.filterSale;
        renderProductsForSale();
    });
});

function renderProductsForSale(searchTerm = '') {
    const productsList = document.getElementById('products-list');
    
    let filteredProducts = appData.inventory.filter(item => 
        item.name.toLowerCase().includes(searchTerm)
    );
    
    // Filtrar por categoría
    if (currentSalesFilter !== 'all') {
        filteredProducts = filteredProducts.filter(item => item.category === currentSalesFilter);
    }
    
    if (filteredProducts.length === 0) {
        productsList.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem; grid-column: 1/-1;">No hay productos disponibles</p>';
        return;
    }
    
    productsList.innerHTML = filteredProducts.map(item => {
        const outOfStock = item.quantity === 0;
        const lowStock = item.quantity > 0 && item.quantity <= item.minStock;
        
        return `
            <div class="product-card ${outOfStock ? 'out-of-stock' : lowStock ? 'low-stock' : ''}" 
                 onclick="${!outOfStock ? `addToCart('${item.id}')` : ''}"
                 style="${outOfStock ? 'cursor: not-allowed;' : ''}">
                <div class="product-name">${item.name}</div>
                <div class="product-price">$${item.price.toFixed(2)}</div>
                <div class="product-stock">${outOfStock ? '❌ Agotado' : lowStock ? `⚠️ ${item.quantity}` : `✓ ${item.quantity}`}</div>
            </div>
        `;
    }).join('');
}

window.addToCart = (itemId) => {
    const item = appData.inventory.find(i => i.id === itemId);
    if (!item || item.quantity === 0) return;
    
    const cartItem = currentCart.find(ci => ci.id === itemId);
    
    if (cartItem) {
        if (cartItem.quantity < item.quantity) {
            cartItem.quantity++;
        } else {
            alert('No hay más stock disponible');
            return;
        }
    } else {
        currentCart.push({
            id: item.id,
            name: item.name,
            price: item.price,
            quantity: 1,
            maxQuantity: item.quantity
        });
    }
    
    renderCart();
};

function renderCart() {
    const cartItems = document.getElementById('cart-items');
    const cartTotal = document.getElementById('cart-total');
    const completeSaleBtn = document.getElementById('complete-sale-btn');
    
    if (currentCart.length === 0) {
        cartItems.innerHTML = '<p class="empty-cart">Sin productos en la orden</p>';
        cartTotal.textContent = '$0.00';
        completeSaleBtn.disabled = true;
        return;
    }
    
    const total = currentCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    
    cartItems.innerHTML = currentCart.map(item => `
        <div class="cart-item">
            <div class="cart-item-info">
                <div class="cart-item-name">${item.name}</div>
                <div class="cart-item-details">$${item.price.toFixed(2)} × ${item.quantity} = $${(item.price * item.quantity).toFixed(2)}</div>
            </div>
            <div class="cart-item-controls">
                <div class="quantity-control">
                    <button class="quantity-btn" onclick="updateCartQuantity('${item.id}', -1)">-</button>
                    <span style="color: #F5E6D3; font-weight: 600;">${item.quantity}</span>
                    <button class="quantity-btn" onclick="updateCartQuantity('${item.id}', 1)">+</button>
                </div>
                <button class="cart-item-remove" onclick="removeFromCart('${item.id}')">×</button>
            </div>
        </div>
    `).join('');
    
    cartTotal.textContent = `$${total.toFixed(2)}`;
    completeSaleBtn.disabled = false;
}

window.updateCartQuantity = (itemId, change) => {
    const cartItem = currentCart.find(ci => ci.id === itemId);
    if (!cartItem) return;
    
    const newQuantity = cartItem.quantity + change;
    
    if (newQuantity <= 0) {
        removeFromCart(itemId);
        return;
    }
    
    if (newQuantity > cartItem.maxQuantity) {
        alert('No hay más stock disponible');
        return;
    }
    
    cartItem.quantity = newQuantity;
    renderCart();
};

window.removeFromCart = (itemId) => {
    currentCart = currentCart.filter(item => item.id !== itemId);
    renderCart();
};

completeSaleBtn.addEventListener('click', async () => {
    if (currentCart.length === 0) return;
    
    const total = currentCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    
    // Actualizar inventario
    currentCart.forEach(cartItem => {
        const inventoryItem = appData.inventory.find(i => i.id === cartItem.id);
        if (inventoryItem) {
            inventoryItem.quantity -= cartItem.quantity;
        }
    });
    
    // Registrar venta
    const sale = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        items: [...currentCart],
        total: total
    };
    
    appData.sales.push(sale);
    
    await saveData();
    
    // Limpiar carrito
    currentCart = [];
    renderCart();
    renderProductsForSale();
    renderInventory();
    renderSalesHistory();
    updateDailyStats();
    
    alert(`✅ Venta completada por $${total.toFixed(2)}`);
});

function renderSalesHistory() {
    const salesHistoryList = document.getElementById('sales-history-list');
    
    // Filtrar ventas de hoy
    const today = new Date().toDateString();
    const todaySales = appData.sales.filter(sale => {
        const saleDate = new Date(sale.date).toDateString();
        return saleDate === today;
    }).reverse();
    
    if (todaySales.length === 0) {
        salesHistoryList.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem;">No hay ventas hoy</p>';
        return;
    }
    
    salesHistoryList.innerHTML = todaySales.map(sale => {
        const date = new Date(sale.date);
        const timeStr = date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        
        return `
            <div class="sale-item">
                <div class="sale-header">
                    <span class="sale-time">${timeStr}</span>
                    <span class="sale-total">$${sale.total.toFixed(2)}</span>
                </div>
                <div class="sale-items">
                    ${sale.items.map(item => `${item.name} (×${item.quantity})`).join(', ')}
                </div>
            </div>
        `;
    }).join('');
}

function updateDailyStats() {
    const today = new Date().toDateString();
    const todaySales = appData.sales.filter(sale => {
        const saleDate = new Date(sale.date).toDateString();
        return saleDate === today;
    });
    
    const todayTotal = todaySales.reduce((sum, sale) => sum + sale.total, 0);
    
    document.getElementById('today-sales-count').textContent = todaySales.length;
    document.getElementById('today-total').textContent = `$${todayTotal.toFixed(2)}`;
}

// ===================
// REPORTES
// ===================

function setDefaultDateFilters() {
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 7);
    
    document.getElementById('report-start-date').valueAsDate = startDate;
    document.getElementById('report-end-date').valueAsDate = today;
}

document.getElementById('filter-reports-btn').addEventListener('click', () => {
    renderReports();
});

function renderReports() {
    const startDate = new Date(document.getElementById('report-start-date').value);
    const endDate = new Date(document.getElementById('report-end-date').value);
    endDate.setHours(23, 59, 59, 999);
    
    const filteredSales = appData.sales.filter(sale => {
        const saleDate = new Date(sale.date);
        return saleDate >= startDate && saleDate <= endDate;
    });
    
    // Calcular estadísticas
    const totalSales = filteredSales.reduce((sum, sale) => sum + sale.total, 0);
    const salesCount = filteredSales.length;
    const avgSale = salesCount > 0 ? totalSales / salesCount : 0;
    
    // Contar productos vendidos
    const productSales = {};
    let totalItemsSold = 0;
    
    filteredSales.forEach(sale => {
        sale.items.forEach(item => {
            totalItemsSold += item.quantity;
            if (productSales[item.id]) {
                productSales[item.id].quantity += item.quantity;
                productSales[item.id].revenue += item.price * item.quantity;
            } else {
                productSales[item.id] = {
                    name: item.name,
                    quantity: item.quantity,
                    revenue: item.price * item.quantity
                };
            }
        });
    });
    
    // Top productos
    const topProducts = Object.entries(productSales)
        .map(([id, data]) => ({ id, ...data }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);
    
    // Actualizar UI
    document.getElementById('report-total-sales').textContent = `$${totalSales.toFixed(2)}`;
    document.getElementById('report-sales-count').textContent = `${salesCount} ventas`;
    document.getElementById('report-items-sold').textContent = totalItemsSold;
    document.getElementById('report-avg-sale').textContent = `$${avgSale.toFixed(2)}`;
    
    if (topProducts.length > 0) {
        document.getElementById('report-top-product').textContent = topProducts[0].name;
        document.getElementById('report-top-product-count').textContent = `${topProducts[0].quantity} vendidos`;
    } else {
        document.getElementById('report-top-product').textContent = '-';
        document.getElementById('report-top-product-count').textContent = '0 vendidos';
    }
    
    // Renderizar top 5
    const topProductsList = document.getElementById('top-products-list');
    if (topProducts.length === 0) {
        topProductsList.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem;">No hay ventas en este periodo</p>';
    } else {
        topProductsList.innerHTML = topProducts.map((product, index) => {
            const item = appData.inventory.find(i => i.name === product.name);
            return `
                <div class="top-product-item">
                    <div class="top-product-rank">#${index + 1}</div>
                    <div class="top-product-info">
                        <div class="top-product-name">${product.name}</div>
                        <div class="top-product-category">${item ? getCategoryIcon(item.category) + ' ' + item.category : ''}</div>
                    </div>
                    <div class="top-product-stats">
                        <div class="top-product-quantity">${product.quantity}</div>
                        <div class="top-product-revenue">$${product.revenue.toFixed(2)}</div>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    // Productos con bajo stock
    const lowStockItems = appData.inventory.filter(item => item.quantity <= item.minStock);
    const lowStockReport = document.getElementById('low-stock-report');
    
    if (lowStockItems.length === 0) {
        lowStockReport.innerHTML = '<p style="text-align: center; color: rgba(245, 230, 211, 0.5); padding: 2rem;">✓ Todos los productos tienen stock suficiente</p>';
    } else {
        lowStockReport.innerHTML = lowStockItems.map(item => `
            <div class="low-stock-item">
                <div class="low-stock-name">${item.name}</div>
                <div class="low-stock-detail">Stock actual: ${item.quantity} | Mínimo: ${item.minStock}</div>
            </div>
        `).join('');
    }
}

// Iniciar la aplicación
authenticateAndStart();
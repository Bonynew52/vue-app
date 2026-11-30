<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useConvexMutation, useConvexQuery } from 'convex-vue'
import { api } from '../../convex/_generated/api'
import { authClient } from '../lib/auth-client'
import { formatMXN } from '../utils/formatPrice'
import mascotIcon from '../assets/brand/mascot.svg'

const router = useRouter()

const session = ref(null)
const isBooting = ref(true)
const queryText = ref('')
const mode = ref('product')
const selectedProductId = ref('')
const formError = ref('')
const formSuccess = ref('')

const productForm = reactive({
  sku: '',
  name: '',
  price: '',
  stock: '',
  lowStock: '',
})

const movementForm = reactive({
  quantity: '',
  reason: '',
  reference: '',
})

const productQuery = useConvexQuery(api.basicDatabase.listProducts, () => ({
  status: 'active',
  limit: 200,
}))
const createProduct = useConvexMutation(api.basicDatabase.createProduct)
const createMovement = useConvexMutation(api.basicDatabase.createInventoryMovement)

const products = computed(() => productQuery.data.value || [])
const visibleProducts = computed(() => {
  const needle = queryText.value.trim().toLowerCase()
  if (!needle) {
    return products.value
  }
  return products.value.filter((product) =>
    `${product.sku} ${product.name}`.toLowerCase().includes(needle),
  )
})

const selectedProduct = computed(() =>
  products.value.find((product) => product._id === selectedProductId.value),
)
const totalUnits = computed(() =>
  products.value.reduce((total, product) => total + Number(product.stockQuantity || 0), 0),
)
const lowStockCount = computed(() =>
  products.value.filter((product) => {
    if (product.lowStockThreshold == null) {
      return false
    }
    return product.stockQuantity <= product.lowStockThreshold
  }).length,
)
const isSaving = computed(() => createProduct.isPending.value || createMovement.isPending.value)
const error = computed(() => formError.value || productQuery.error.value?.message || '')

function money(cents) {
  return formatMXN((Number(cents) || 0) / 100)
}

function stockLabel(value) {
  return Number(value || 0).toLocaleString('es-MX', { maximumFractionDigits: 3 })
}

function centsFromPesos(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

function numberFromInput(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? amount : 0
}

function resetMessages() {
  formError.value = ''
  formSuccess.value = ''
}

function selectProduct(productId) {
  selectedProductId.value = productId
  mode.value = 'entry'
  resetMessages()
}

async function saveProduct() {
  resetMessages()
  try {
    const productId = await createProduct.mutate({
      sku: productForm.sku,
      name: productForm.name,
      priceCents: centsFromPesos(productForm.price),
      stockQuantity: numberFromInput(productForm.stock),
      lowStockThreshold: productForm.lowStock === '' ? undefined : numberFromInput(productForm.lowStock),
    })
    selectedProductId.value = productId
    Object.assign(productForm, { sku: '', name: '', price: '', stock: '', lowStock: '' })
    formSuccess.value = 'Producto agregado.'
  } catch (saveError) {
    formError.value = saveError.message
  }
}

async function saveMovement(type) {
  resetMessages()
  if (!selectedProductId.value) {
    formError.value = 'Selecciona un producto.'
    return
  }

  const rawQuantity = numberFromInput(movementForm.quantity)
  const quantity = type === 'sale' || type === 'waste' ? -Math.abs(rawQuantity) : rawQuantity

  try {
    await createMovement.mutate({
      productId: selectedProductId.value,
      type,
      quantity,
      reason: movementForm.reason || (type === 'purchase' ? 'Entrada de inventario' : 'Ajuste manual'),
      reference: movementForm.reference || undefined,
      createdBy: session.value?.user?.email || session.value?.user?.name || 'staff',
    })
    Object.assign(movementForm, { quantity: '', reason: '', reference: '' })
    formSuccess.value = type === 'purchase' ? 'Entrada registrada.' : 'Ajuste registrado.'
  } catch (saveError) {
    formError.value = saveError.message
  }
}

async function loadSession() {
  const result = await authClient.getSession()
  session.value = result?.data || null
  if (!session.value) {
    await router.replace({ name: 'login', query: { redirect: '/inventario' } })
    return
  }
  isBooting.value = false
}

async function signOut() {
  await authClient.signOut()
  await router.replace({ name: 'login', query: { redirect: '/inventario' } })
}

onMounted(loadSession)
</script>

<template>
  <main class="inventory">
    <header class="topbar">
      <div class="brand">
        <img class="brand__mark" :src="mascotIcon" alt="" />
        <div>
          <h1>Inventario</h1>
          <p>Productos, stock y movimientos</p>
        </div>
      </div>

      <div class="summary" aria-label="Resumen de inventario">
        <span><b>{{ products.length }}</b> productos</span>
        <span><b>{{ stockLabel(totalUnits) }}</b> unidades</span>
        <span><b>{{ lowStockCount }}</b> bajo stock</span>
      </div>

      <button class="signout" type="button" @click="signOut">Salir</button>
    </header>

    <section v-if="isBooting" class="boot">Cargando inventario...</section>

    <template v-else>
      <p v-if="error" class="notice notice--error" role="alert">{{ error }}</p>
      <p v-if="formSuccess" class="notice notice--ok" role="status">{{ formSuccess }}</p>

      <div class="workspace">
        <section class="panel panel--list">
          <div class="search">
            <label for="inventory-search">Buscar</label>
            <input
              id="inventory-search"
              v-model="queryText"
              type="search"
              placeholder="Coca"
              autocomplete="off"
            />
          </div>

          <div class="table" role="table" aria-label="Productos en inventario">
            <div class="row row--head" role="row">
              <span role="columnheader">Producto</span>
              <span role="columnheader">SKU</span>
              <span role="columnheader">Stock</span>
              <span role="columnheader">Precio</span>
            </div>

            <button
              v-for="product in visibleProducts"
              :key="product._id"
              class="row row--button"
              :class="{ active: product._id === selectedProductId }"
              type="button"
              role="row"
              @click="selectProduct(product._id)"
            >
              <span role="cell">{{ product.name }}</span>
              <span role="cell">{{ product.sku }}</span>
              <span role="cell" class="stock">{{ stockLabel(product.stockQuantity) }}</span>
              <span role="cell">{{ money(product.priceCents) }}</span>
            </button>

            <div v-if="visibleProducts.length === 0" class="empty">
              No hay productos que coincidan con la busqueda.
            </div>
          </div>
        </section>

        <aside class="panel panel--actions">
          <div class="tabs" role="group" aria-label="Acciones de inventario">
            <button :class="{ active: mode === 'product' }" type="button" @click="mode = 'product'">
              Agregar producto
            </button>
            <button :class="{ active: mode === 'entry' }" type="button" @click="mode = 'entry'">
              Registrar entrada
            </button>
            <button :class="{ active: mode === 'adjustment' }" type="button" @click="mode = 'adjustment'">
              Registrar ajuste
            </button>
          </div>

          <form v-if="mode === 'product'" class="form" @submit.prevent="saveProduct">
            <h2>Agregar producto</h2>
            <label>
              Producto
              <input v-model="productForm.name" required placeholder="Coca-Cola" />
            </label>
            <label>
              SKU
              <input v-model="productForm.sku" required placeholder="COCA-355" />
            </label>
            <div class="form__grid">
              <label>
                Precio
                <input v-model="productForm.price" required type="number" min="0" step="0.01" placeholder="25" />
              </label>
              <label>
                Stock inicial
                <input v-model="productForm.stock" type="number" step="0.001" placeholder="20" />
              </label>
            </div>
            <label>
              Bajo stock
              <input v-model="productForm.lowStock" type="number" step="0.001" placeholder="5" />
            </label>
            <button class="primary" type="submit" :disabled="isSaving">
              {{ isSaving ? 'Guardando...' : 'Agregar producto' }}
            </button>
          </form>

          <form v-else class="form" @submit.prevent="saveMovement(mode === 'entry' ? 'purchase' : 'adjustment')">
            <h2>{{ mode === 'entry' ? 'Registrar entrada' : 'Registrar ajuste' }}</h2>
            <label>
              Producto
              <select v-model="selectedProductId" required>
                <option value="">Selecciona uno</option>
                <option v-for="product in products" :key="product._id" :value="product._id">
                  {{ product.name }} - {{ stockLabel(product.stockQuantity) }}
                </option>
              </select>
            </label>
            <label>
              Cantidad
              <input
                v-model="movementForm.quantity"
                required
                type="number"
                step="0.001"
                :placeholder="mode === 'entry' ? '10' : '-2 o 2'"
              />
            </label>
            <label>
              Motivo
              <input
                v-model="movementForm.reason"
                :placeholder="mode === 'entry' ? 'Compra a proveedor' : 'Conteo fisico'"
              />
            </label>
            <label>
              Referencia
              <input v-model="movementForm.reference" placeholder="Factura, nota o turno" />
            </label>
            <div v-if="selectedProduct" class="selected">
              <span>{{ selectedProduct.name }}</span>
              <b>Stock actual: {{ stockLabel(selectedProduct.stockQuantity) }}</b>
            </div>
            <button class="primary" type="submit" :disabled="isSaving">
              {{ isSaving ? 'Guardando...' : mode === 'entry' ? 'Registrar entrada' : 'Registrar ajuste' }}
            </button>
          </form>
        </aside>
      </div>
    </template>
  </main>
</template>

<style scoped>
.inventory {
  --bg: #fff8ef;
  --surface: #ffffff;
  --line: #eadbc6;
  --line-soft: #f4e9da;
  --ink: #2e1c12;
  --muted: #8b7463;
  --coffee: #7e4743;
  --orange: #d36c00;
  --orange-press: #b85e00;
  --green: #1f9d57;
  --danger: #c0392b;

  min-height: 100svh;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-body);
}

.topbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px 22px;
  padding: max(14px, env(safe-area-inset-top)) clamp(16px, 3vw, 32px) 14px;
  border-bottom: 1px solid var(--line);
  background: color-mix(in srgb, var(--bg) 82%, #fff);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-right: auto;
}

.brand__mark {
  width: 42px;
  height: 42px;
}

h1,
h2,
p {
  margin: 0;
}

.brand h1 {
  font-size: 1.45rem;
  line-height: 1.05;
}

.brand p {
  margin-top: 3px;
  color: var(--muted);
  font-size: 0.86rem;
  font-weight: 700;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.summary span {
  display: grid;
  min-width: 92px;
  padding: 7px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--muted);
  font-size: 0.72rem;
  font-weight: 800;
  text-transform: uppercase;
}

.summary b {
  color: var(--ink);
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
}

.signout,
.primary,
.tabs button,
.row--button {
  cursor: pointer;
}

.signout {
  min-height: 42px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--ink);
  font-weight: 800;
}

.boot {
  padding: 42px;
  color: var(--muted);
  font-weight: 700;
  text-align: center;
}

.notice {
  margin: 14px clamp(16px, 3vw, 32px) 0;
  padding: 10px 13px;
  border-radius: 8px;
  font-weight: 800;
}

.notice--error {
  border: 1px solid rgb(192 57 43 / 26%);
  background: rgb(192 57 43 / 8%);
  color: var(--danger);
}

.notice--ok {
  border: 1px solid rgb(31 157 87 / 26%);
  background: rgb(31 157 87 / 8%);
  color: #116149;
}

.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 380px);
  gap: clamp(16px, 2.5vw, 28px);
  padding: clamp(16px, 3vw, 32px);
}

.panel {
  min-width: 0;
}

.search {
  display: grid;
  gap: 7px;
  margin-bottom: 14px;
}

label {
  display: grid;
  gap: 7px;
  color: var(--coffee);
  font-size: 0.74rem;
  font-weight: 900;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

input,
select {
  width: 100%;
  min-height: 46px;
  padding: 0 13px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fffdf8;
  color: var(--ink);
  font: inherit;
  font-weight: 700;
}

input:focus,
select:focus {
  outline: none;
  border-color: var(--orange);
  box-shadow: 0 0 0 3px rgb(211 108 0 / 16%);
}

.table {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
}

.row {
  display: grid;
  grid-template-columns: minmax(130px, 1.3fr) minmax(92px, 0.7fr) 86px 96px;
  gap: 12px;
  align-items: center;
  width: 100%;
  min-height: 48px;
  padding: 0 14px;
  border: 0;
  border-bottom: 1px solid var(--line-soft);
  background: transparent;
  color: var(--ink);
  text-align: left;
}

.row--head {
  min-height: 38px;
  background: #f7ecdd;
  color: var(--coffee);
  font-size: 0.72rem;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.row--button {
  font-weight: 700;
}

.row--button:hover,
.row--button.active {
  background: rgb(211 108 0 / 8%);
}

.stock {
  color: var(--green);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}

.empty {
  padding: 28px 18px;
  color: var(--muted);
  font-weight: 700;
  text-align: center;
}

.panel--actions {
  align-self: start;
}

.tabs {
  display: grid;
  grid-template-columns: 1fr;
  gap: 7px;
  margin-bottom: 14px;
}

.tabs button {
  min-height: 42px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--muted);
  font-weight: 900;
}

.tabs button.active {
  border-color: var(--coffee);
  background: var(--coffee);
  color: #fff;
}

.form {
  display: grid;
  gap: 13px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
}

.form h2 {
  font-size: 1.05rem;
}

.form__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.selected {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #f7ecdd;
  color: var(--coffee);
  font-size: 0.86rem;
  font-weight: 800;
}

.primary {
  min-height: 48px;
  border: 0;
  border-radius: 8px;
  background: var(--orange);
  color: #fff;
  font-weight: 900;
}

.primary:hover {
  background: var(--orange-press);
}

.primary:disabled {
  cursor: progress;
  opacity: 0.65;
}

@media (max-width: 860px) {
  .workspace {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .summary,
  .signout {
    width: 100%;
  }

  .summary span {
    flex: 1 1 0;
  }

  .row {
    grid-template-columns: minmax(120px, 1fr) 72px 64px;
  }

  .row span:nth-child(2) {
    display: none;
  }

  .form__grid {
    grid-template-columns: 1fr;
  }
}
</style>

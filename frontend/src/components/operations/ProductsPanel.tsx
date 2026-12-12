import React from "react";
import { MenuItem, MarketProduct, UserProfile } from "../../types";
import { formatRupiah as rp } from "../../utils/pricing";

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export interface ProductsPanelProps {
  user: UserProfile;
  stores: UserProfile[];
  currentStore: UserProfile | undefined;
  setStoreId: (id: string) => void;
  editing: MenuItem | MarketProduct | null;
  setEditing: (x: MenuItem | MarketProduct | null) => void;
  productPhoto: string;
  setProductPhoto: (s: string) => void;
  upload: (file: File | undefined, cb: (s: string) => void) => Promise<void>;
  saveProduct: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  food: MenuItem[];
  products: MarketProduct[];
  busy: boolean;
}

export function ProductsPanel(p: ProductsPanelProps) {
  const { user, stores, currentStore, setStoreId, editing, setEditing, productPhoto, setProductPhoto, upload, saveProduct, food, products, busy } = p;
  return (
  <div>
    <div className="ops-toolbar">
      <h2>Produk & harga</h2>
      <label>
        Toko
        <select
          value={currentStore?.storeId || ""}
          onChange={(e) => {
            setStoreId(e.target.value);
            setEditing(null);
            setProductPhoto("");
          }}
        >
          {stores.map((a) => (
            <option key={a.id} value={a.storeId}>
              {a.storeName || a.name} ·{" "}
              {a.storeType === "food" ? "Makanan" : "Retail"}
            </option>
          ))}
        </select>
      </label>
    </div>
    {currentStore ? (
      <>
        <form
          key={(editing?.id || "new") + currentStore.id}
          className="ops-card ops-form"
          onSubmit={saveProduct}
        >
          <h3>{editing ? "Edit produk" : "Tambah produk"}</h3>
          <label>
            Nama produk
            <input name="name" required defaultValue={editing?.name} />
          </label>
          <label>
            Deskripsi
            <textarea
              name="description"
              defaultValue={editing?.description}
            />
          </label>
          <label>
            Kategori
            <input
              name="category"
              required
              defaultValue={editing?.category || "Pilihan toko"}
            />
          </label>
          <label>
            Harga (Rp)
            <input
              name="price"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={editing?.price}
            />
          </label>
          <label>
            Stok
            <input
              name="stock"
              type="number"
              min="0"
              step="1"
              required
              defaultValue={editing?.stock ?? 1}
            />
          </label>
          <label>
            Foto produk
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) =>
                upload(e.target.files?.[0], setProductPhoto)
              }
            />
          </label>
          {(productPhoto || editing?.imageUrl) && (
            <img
              className="ops-preview"
              src={productPhoto || editing?.imageUrl}
              alt="Pratinjau produk"
            />
          )}
          <div className="ops-actions">
            <button disabled={busy}>Simpan produk</button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setProductPhoto("");
                }}
              >
                Batal edit
              </button>
            )}
          </div>
        </form>
        <div className="ops-product-grid">
          {(currentStore.storeType === "food"
            ? food.filter(
                (x) => x.restaurantId === currentStore.storeId,
              )
            : products.filter(
                (x) => x.sellerId === currentStore.storeId,
              )
          ).map((x) => (
            <article key={x.id} className="ops-card">
              {x.imageUrl && (
                <img
                  className="ops-product-photo"
                  src={x.imageUrl}
                  alt={x.name}
                />
              )}
              <h3>{x.name}</h3>
              <p>
                {rp(x.price)} · Stok {x.stock}
              </p>
              <button
                onClick={() => {
                  setEditing(x);
                  setProductPhoto("");
                }}
              >
                Edit harga & foto
              </button>
            </article>
          ))}
        </div>
      </>
    ) : (
      <p>Lengkapi kategori toko di Pengaturan akun dahulu.</p>
    )}
  </div>
  );
}

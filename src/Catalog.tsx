import { useState } from "react";
import { db, errorMessage, label, money, type Row } from "./api";
import { useTable } from "./useTable";
import { LoadMore } from "./LoadMore";
type Field = {
  key: string;
  title: string;
  type?: string;
  options?: string[];
  required?: boolean;
  min?: number;
  max?: number;
  step?: string;
};
const definitions: Record<string, { table: string; fields: Field[] }> = {
  Products: {
    table: "products",
    fields: [
      { key: "id", title: "Product code", required: true },
      { key: "name", title: "Name", required: true },
      {
        key: "department",
        title: "Department",
        options: ["restaurant", "supermarket"],
      },
      { key: "category_id", title: "Category", type: "category" },
      { key: "description", title: "Description", type: "textarea" },
      {
        key: "price_kobo",
        title: "Price in kobo",
        type: "number",
        required: true,
        min: 1,
      },
      {
        key: "stock",
        title: "Available units",
        type: "number",
        required: true,
        min: 0,
      },
      { key: "image_url", title: "Image URL", type: "url" },
    ],
  },
  Categories: {
    table: "categories",
    fields: [
      { key: "name", title: "Name", required: true },
      {
        key: "department",
        title: "Department",
        options: ["restaurant", "supermarket"],
      },
    ],
  },
  Modifiers: {
    table: "modifiers",
    fields: [
      { key: "name", title: "Name", required: true },
      { key: "product_id", title: "Product", type: "product", required: true },
      {
        key: "price_kobo",
        title: "Extra price in kobo",
        type: "number",
        required: true,
        min: 0,
      },
    ],
  },
  "Delivery zones": {
    table: "zones",
    fields: [
      { key: "name", title: "Name", required: true },
      {
        key: "lat",
        title: "Center latitude",
        type: "number",
        required: true,
        min: -90,
        max: 90,
        step: "any",
      },
      {
        key: "lng",
        title: "Center longitude",
        type: "number",
        required: true,
        min: -180,
        max: 180,
        step: "any",
      },
      {
        key: "radius_m",
        title: "Radius in meters",
        type: "number",
        required: true,
        min: 1,
      },
      {
        key: "fee_kobo",
        title: "Delivery fee in kobo",
        type: "number",
        required: true,
        min: 0,
      },
    ],
  },
};
export function Catalog({ section }: { section: string }) {
  const definition = definitions[section],
    { rows, error, loading, refresh, hasMore, loadMore } = useTable(
      definition.table,
    );
  const categoryData = useTable("categories"),
    productData = useTable("products");
  const categories = categoryData.rows,
    products = productData.rows;
  const [editing, setEditing] = useState<Row | null>(null),
    [form, setForm] = useState<Record<string, unknown>>({}),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState(""),
    [query, setQuery] = useState("");
  function edit(row: Row | null) {
    setEditing(row);
    setForm(
      row
        ? { ...row }
        : {
            active: true,
            department: "restaurant",
            stock: 0,
            price_kobo: 0,
            fee_kobo: 0,
          },
    );
    setActionError("");
    setOpen(true);
  }
  async function save() {
    setBusy(true);
    setActionError("");
    try {
      const payload: Record<string, unknown> = { active: Boolean(form.active) };
      for (const field of definition.fields) {
        const value = form[field.key];
        payload[field.key] =
          field.type === "number"
            ? Number(value)
            : field.key === "category_id"
              ? value || null
              : String(value ?? "");
      }
      let result;
      if (editing) {
        delete payload.id;
        let update = db!
          .from(definition.table)
          .update(payload)
          .eq("id", editing.id);
        if (definition.table === "products")
          update = update.eq("stock", editing.stock);
        result = await update.select("id");
        if (!result.error && !result.data?.length)
          throw new Error(
            "This record changed while you were editing. Close this form, refresh the page, and reopen it before saving.",
          );
      } else result = await db!.from(definition.table).insert(payload);
      if (result.error) throw result.error;
      setOpen(false);
      await refresh();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function archive(row: Row) {
    setActionError("");
    const { error } = await db!
      .from(definition.table)
      .update({ active: !row.active })
      .eq("id", row.id);
    if (error) setActionError(error.message);
    else await refresh();
  }
  async function upload(file: File) {
    setBusy(true);
    setActionError("");
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 5 * 1024 * 1024
      )
        throw new Error("Choose a JPEG, PNG, or WebP image under 5 MB.");
      const path = `products/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
      const result = await db!.storage
        .from("catalog")
        .upload(path, file, { contentType: file.type });
      if (result.error) throw result.error;
      setForm((f) => ({
        ...f,
        image_url: db!.storage.from("catalog").getPublicUrl(path).data
          .publicUrl,
      }));
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Store management</p>
          <h1>{section}</h1>
          <p className="muted">
            {section === "Products"
              ? "Manage what customers can order and the units available."
              : "Keep your store information current."}
          </p>
        </div>
        <button onClick={() => edit(null)}>
          Add{" "}
          {section === "Delivery zones"
            ? "zone"
            : section.slice(0, -1).toLowerCase()}
        </button>
      </div>
      <div className="toolbar">
        <p>
          {rows.length} {section.toLowerCase()}
        </p>
        <input
          aria-label={`Search ${section.toLowerCase()}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name"
        />
      </div>
      {(error || actionError) && !open && (
        <p className="error" role="alert">
          {error || actionError}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Details</th>
              <th>Availability</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) =>
                String(r.name).toLowerCase().includes(query.toLowerCase()),
              )
              .map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="product-name">
                      {Boolean(row.image_url) && (
                        <img src={String(row.image_url)} alt="" />
                      )}
                      <div>
                        <strong>{String(row.name)}</strong>
                        <small>
                          {row.description
                            ? String(row.description)
                            : label(row.department)}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>
                    {row.price_kobo !== undefined
                      ? money(row.price_kobo)
                      : row.fee_kobo !== undefined
                        ? `${money(row.fee_kobo)} delivery`
                        : row.product_id
                          ? String(row.product_id)
                          : "—"}
                    {row.stock !== undefined && (
                      <small>{Number(row.stock)} units available</small>
                    )}
                    {row.radius_m !== undefined && (
                      <small>{Number(row.radius_m)} m radius</small>
                    )}
                  </td>
                  <td>
                    <span
                      className={`status ${row.active ? "delivered" : "cancelled"}`}
                    >
                      {row.active ? "Active" : "Archived"}
                    </span>
                  </td>
                  <td>
                    <div className="actions">
                      <button
                        className="secondary compact"
                        onClick={() => edit(row)}
                      >
                        Edit
                      </button>
                      <button
                        className="text-button"
                        onClick={() => void archive(row)}
                      >
                        {row.active ? "Archive" : "Restore"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!rows.length && (
          <div className="empty">
            <h2>
              {loading
                ? "Loading…"
                : `Add your first ${section === "Delivery zones" ? "zone" : section.slice(0, -1).toLowerCase()}`}
            </h2>
            <p>Use the add button to make it available to your store.</p>
          </div>
        )}
      </div>
      <LoadMore
        count={rows.length}
        hasMore={hasMore}
        loading={loading}
        loadMore={loadMore}
      />
      {open && (
        <div className="overlay">
          <section
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label={editing ? "Edit record" : "Add record"}
          >
            <div className="drawer-heading">
              <h2>
                {editing ? "Edit" : "Add"}{" "}
                {section === "Delivery zones"
                  ? "zone"
                  : section.slice(0, -1).toLowerCase()}
              </h2>
              <button className="secondary" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <fieldset disabled={busy}>
                {definition.fields.map((field) => (
                  <label key={field.key}>
                    {field.title}
                    {field.type === "textarea" ? (
                      <textarea
                        value={String(form[field.key] ?? "")}
                        onChange={(e) =>
                          setForm({ ...form, [field.key]: e.target.value })
                        }
                      />
                    ) : field.options ||
                      ["category", "product"].includes(field.type ?? "") ? (
                      <select
                        value={String(form[field.key] ?? "")}
                        required={field.required}
                        onChange={(e) =>
                          setForm({ ...form, [field.key]: e.target.value })
                        }
                      >
                        {!field.options && (
                          <option value="">Choose {field.type}</option>
                        )}
                        {(
                          field.options ??
                          (field.type === "category"
                            ? categories
                            : products
                          ).map((r) => r.id)
                        ).map((value) => (
                          <option key={value} value={value}>
                            {field.options
                              ? label(value)
                              : String(
                                  (field.type === "category"
                                    ? categories
                                    : products
                                  ).find((r) => r.id === value)?.name ?? value,
                                )}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type ?? "text"}
                        value={String(form[field.key] ?? "")}
                        required={field.required}
                        disabled={!!editing && field.key === "id"}
                        min={field.min}
                        max={field.max}
                        step={field.step ?? 1}
                        onChange={(e) =>
                          setForm({ ...form, [field.key]: e.target.value })
                        }
                      />
                    )}
                  </label>
                ))}
                {section === "Products" && categoryData.hasMore && (
                  <button
                    type="button"
                    className="secondary compact"
                    disabled={categoryData.loading}
                    onClick={() => void categoryData.loadMore()}
                  >
                    Load more category choices
                  </button>
                )}
                {section === "Modifiers" && productData.hasMore && (
                  <button
                    type="button"
                    className="secondary compact"
                    disabled={productData.loading}
                    onClick={() => void productData.loadMore()}
                  >
                    Load more product choices
                  </button>
                )}
                {section === "Products" && (
                  <label>
                    Upload product image
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        if (e.target.files?.[0]) void upload(e.target.files[0]);
                      }}
                    />
                  </label>
                )}
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={Boolean(form.active)}
                    onChange={(e) =>
                      setForm({ ...form, active: e.target.checked })
                    }
                  />
                  Available to customers
                </label>
                {actionError && (
                  <p className="error" role="alert">
                    {actionError}
                  </p>
                )}
                <button>{busy ? "Saving…" : "Save changes"}</button>
              </fieldset>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

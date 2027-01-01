
import { useEffect, useState } from "react";

const API_URL = "http://localhost:5000";

export default function ProductImageUpload({
  value,
  onUploaded,
  onUploading,
}) {
  const [preview, setPreview] = useState(value || "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPreview(value || "");
  }, [value]);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be smaller than 5 MB.");
      return;
    }

    setError("");
    const temporaryPreview = URL.createObjectURL(file);
    setPreview(temporaryPreview);
    setUploading(true);
    onUploading?.(true);

    try {
      const formData = new FormData();
      formData.append("image", file);

      const token = localStorage.getItem("bheemdatt-token");
      if (!token) throw new Error("Please log in again.");

      const response = await fetch(`${API_URL}/api/products/upload-image`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Image upload failed.");
      }

      setPreview(data.imageUrl);
      onUploaded(data.imageUrl);
    } catch (err) {
      setPreview(value || "");
      setError(err.message || "Image upload failed.");
    } finally {
      URL.revokeObjectURL(temporaryPreview);
      setUploading(false);
      onUploading?.(false);
      event.target.value = "";
    }
  }

  return (
    <div className="product-image-upload">
      <label>
        Product image (maximum 5 MB)
        <input
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          disabled={uploading}
        />
      </label>

      {preview && (
        <img
          src={preview}
          alt="Product preview"
          style={{
            width: "140px",
            height: "120px",
            objectFit: "cover",
            borderRadius: "10px",
            marginTop: "10px",
          }}
        />
      )}

      {uploading && <p>Uploading image...</p>}
      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}
    </div>
  );
}

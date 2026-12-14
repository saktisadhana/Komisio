import gallery from "../../modern/assets/gallery.png";
import work from "../../modern/assets/work.png";

export function Artwork({ index, stage = false, alt = "" }) {
  const columns = stage ? 2 : 3;
  return (
    <span
      className="art"
      style={{
        "--col": columns,
        "--x": index % columns,
        "--y": Math.floor(index / columns),
      }}
    >
      <img src={stage ? work : gallery} alt={alt} />
    </span>
  );
}

if (import.meta.env.MODE === "firebase") {
  import("./cloud/app.jsx");
} else {
  import("./main.jsx");
}

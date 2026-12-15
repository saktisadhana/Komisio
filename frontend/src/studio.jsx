import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { openPaint } from "../../modern/paint.js";
import paper from "../../modern/assets/work.png";
import { API, request } from "./api";

export default function Studio({ session }) {
  const { id } = useParams();
  const root = useRef(null);
  const [version, redraw] = useState(0);
  useEffect(() => {
    const pending = new AbortController();
    const dialog = root.current.nextElementSibling;
    const names = new MutationObserver(() => {
      const heading = dialog.querySelector("h2,h3");
      if (heading) {
        heading.id = "studio-dialog-title";
        dialog.setAttribute("aria-labelledby", heading.id);
      }
    });
    names.observe(dialog, {
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    const dispose = openPaint(
      root.current,
      id ? "proyek" : "bebas",
      id,
      paper,
      null,
      {
        session,
        server: API,
        back: id ? "/orders/" + encodeURIComponent(id) : "/",
        request: async (path, body) =>
          (
            await request(path, {
              token: session?.token,
              signal: pending.signal,
              method: body ? "POST" : "GET",
              body,
            })
          ).data,
        refresh: () => redraw((n) => n + 1),
      },
    );
    return () => {
      pending.abort();
      names.disconnect();
      dialog.close();
      dispose();
    };
  }, [id, session, version]);
  return (
    <>
      <main ref={root} />
      <dialog />
      <div id="toast" role="status" />
    </>
  );
}

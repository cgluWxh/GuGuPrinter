from __future__ import annotations

from pathlib import Path

from server.app_base import AppConfig, Application
from server.file_server import file_server


app = Application(
    AppConfig(
        id="gugu",
        display_name="GuGuPrinter",
        hosts=("gugu", "gugu.831.moe"),
        origins=(
            "http://gugu.app.localhost:4532",
            "https://gugu.831.moe",
        ),
        client_config={},
    )
)

app.http(
    file_server(
        root=Path(__file__).resolve().parent / "frontend" / "dist",
        mount="/",
        index="index.html",
        spa_fallback="index.html",
    )
)

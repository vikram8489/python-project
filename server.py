"""Entry point to start the Electricity Consumption Dashboard Python server."""

import argparse
from backend.server import run_server


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run the Electricity Consumption Visualization and Analysis Dashboard server."
    )
    parser.add_argument("--host", default="127.0.0.1", help="Host address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="Port number (default: 8000)")
    args = parser.parse_args()
    run_server(host=args.host, port=args.port)


if __name__ == "__main__":
    main()

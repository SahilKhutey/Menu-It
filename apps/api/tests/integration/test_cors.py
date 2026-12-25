"""Integration tests for CORS policy enforcement."""


def test_allowed_frontend_origin(client):
    """Verify preflight OPTIONS request from approved local origins is permitted."""
    for origin in (
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ):
        response = client.options(
            "/api/v1/health",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") == origin


def test_unapproved_origin_not_authorized(client):
    """Verify preflight OPTIONS request from unapproved origin is rejected."""
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://unapproved.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in response.headers

<?php

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if (is_string($path) && (str_ends_with($path, '/config.local.php') || str_starts_with($path, '/.'))) {
    http_response_code(404);
    exit;
}

return false;

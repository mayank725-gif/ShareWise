@echo off
title ShareWise Local Web Server
cd /d "%~dp0"
echo =======================================================
echo Starting ShareWise local server on http://localhost:3000
echo Firebase Authentication requires an HTTP server on localhost.
echo =======================================================
start http://localhost:3000
node local_server.js
pause

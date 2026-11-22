@echo off
title ShareWise - Deploy Firestore Security Rules
cd /d "%~dp0"
echo ========================================================
echo  ShareWise: Deploy Secure Firestore Rules to Firebase
echo ========================================================
echo.
echo Step 1: Authenticating with Firebase...
call npx --yes firebase-tools login
echo.
echo Step 2: Deploying firestore.rules to sharewise-c1695...
call npx --yes firebase-tools deploy --only firestore:rules --project sharewise-c1695
echo.
echo ========================================================
echo  Finished! Press any key to close this window.
echo ========================================================
pause

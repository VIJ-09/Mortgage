@echo off
cd /d "C:\Users\Testing\Desktop\Major_Project\Frontend\mortgage_ui"
npm test -- --reporter=verbose > "C:\Users\Testing\Desktop\Major_Project\test_output.txt" 2>&1
echo Done. Exit code: %ERRORLEVEL% >> "C:\Users\Testing\Desktop\Major_Project\test_output.txt"

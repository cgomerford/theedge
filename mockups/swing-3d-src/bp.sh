cd /private/tmp/claude-501/s/237257151831/scratchpad/swing3d
E=/Users/georgecomerford/Documents/theedge; NODE_PATH=$E/node_modules $E/node_modules/.bin/esbuild stage.mjs --bundle --minify --format=iife --outfile=stage.js --log-level=warning && python3 page.py && cp $E/mockups/swing-3d.html page_test.html

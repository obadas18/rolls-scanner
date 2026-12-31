set +e
node pad.js; A=$?; mkdir -p s2; mv shots/* s2/; node ph.js; B=$?; rm -rf shots; mv s2 shots; exit $((A+B))

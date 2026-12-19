"""Run only the three newly created batches and the new privacy-boundary checks."""
import json
import sys
import unittest
from pathlib import Path
from fresh.run import evaluate
import test_boundary

def verify():
    folder=Path(__file__).resolve().parent
    passed=total=0
    for name in ['cases','second','holdout']:
        data=json.loads((folder/'fresh'/f'{name}.json').read_text('utf8'))
        results=evaluate(folder,data)
        for record in results:
            if not record['ok']:
                print(name,record['id'],record['turns'])
        n=sum(r['ok'] for r in results)
        print(name, n, '/', len(results), 'unexpected disclosure',sum(t['disclosure'] for r in results for t in r['turns']),flush=True)
        passed+=n
        total+=len(results)
    print('Regression',passed,'/',total,flush=True)
    boundary=unittest.defaultTestLoader.loadTestsFromModule(test_boundary)
    checks=unittest.TextTestRunner(verbosity=2,stream=sys.stdout).run(boundary)
    return passed==total==139 and checks.wasSuccessful()

if __name__=='__main__':
    sys.exit(0 if verify() else 1)

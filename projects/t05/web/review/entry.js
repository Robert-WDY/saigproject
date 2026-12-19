'use strict';
if(location.protocol!=='file:'&&!location.search&&!location.hash)location.replace('review/core.html');
else if(location.search==='?desk=1')history.replaceState(null,'',location.pathname+(location.hash||'#forum/home'));

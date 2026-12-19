from audit import run
holdout=[
('大清早到了能不能先拿钥匙','checkin','3 点'),
('Could I stay until 2 pm at an extra cost?','checkout','noon'),
('工作日几点开始吃早饭？','weekday','7 点'),
('Can we have a Western breakfast on Saturday?','weekend','10:30'),
('你们大堂无线网络免费吗？','wifi','公共区域'),
('Do you offer dry cleaning?','laundry','fee'),
('我想在天亮前去健身房','gym','24 小时'),
('Can our baby sleep in a cot?','children','Cots'),
('有没有地方停我的车？','parking','停车场'),
('Can staff speak English at check-in?','international','Mandarin'),
('从汉口火车站过来要转车吗','airport_hankou','江汉路站'),
('Which exit at Dazhi Road gets me closest?','metro','Exit A'),
('出了门夜宵去哪吃？','food','蔡锷路'),
('Any suggestions for an evening stroll?','nearby','riverfront'),
('这里以前住的是什么人呀','history','银行职员'),
('Is this building on the UNESCO list?','heritage','tentative'),
('楼里有没有万里茶道展览','gallery','巴诺夫'),
('When did this place become a hotel?','hotel_open','2024'),
('我房间空调一直响','request','前台'),
('How do I reach reception by phone?','desk','5932 5588')]
if __name__=='__main__':run(holdout,'holdout.json')

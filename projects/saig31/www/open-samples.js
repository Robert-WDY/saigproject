'use strict';
const openSamples=[
 {
  "name": "松屿电器商行",
  "industry": 0,
  "scene": "两个仓库同时卖出最后一件货",
  "turns": [
   "我们是小家电批发商，两个仓库经常同时把最后一件货卖掉，两个店员各记一份表，客户下单后才知道缺货。",
   "现有库存表可以导出，想先花小钱试试。"
  ],
  "result": {
   "title": "先管住最后一件货由谁确认",
   "problem": "两仓库独立记账导致最后一件货被重复售出，客户下单后才发现缺货。",
   "reason": "两边都在看各自的余量。即使昨天的账全对，接单时也可能再次撞单。先验证能不能让两位店员看到同一笔占用，再考虑接系统。",
   "experiment": "取一次撞单的两张库存表，在副本中重演接单。指定一人登记预留，店员等登记确认后再答复客户。再试一次取消订单，看余量能否恢复。",
   "gate": "两人同时申请时只能确认一笔，取消后余量与实物相符。若不能及时登记，维持人工确认，暂缓自动接单。",
   "avoid": "暂不采购任何软件或开发系统，因未验证现有数据结构和人员操作习惯是否支持自动化。",
   "unknown": "两个仓库的库存表字段格式、更新频率及店员实际操作流程是否完全一致。",
   "fact": "T1",
   "sources": [
    {
     "kind": "case",
     "url": "https://www.odoo.com/blog/customer-reviews-6/dl-wholesale-streamlines-wholesale-distribution-with-odoo-real-time-inventory-and-integrated-operations-2533",
     "title": "DL Wholesale Streamlines Wholesale Distribution with Odoo: Real-Time Inventory and Integrated Operations",
     "query": "wholesale",
     "year": null,
     "hash": "7ab6a677aeef7e0f4c54754ecb10f38d0389a943f0795d8e0ca59e931e43396f",
     "quote": "The integration between Odoo Inventory and Website allows DL Wholesale to display up-to-date stock availability on its online store.",
     "passage": "D1.2"
    },
    {
     "kind": "guide",
     "url": "https://www.odoo.com/documentation/18.0/zh_CN/applications/inventory_and_mrp/inventory/warehouses_storage/reporting/stock.html",
     "title": "库存报告",
     "query": "库存预占",
     "year": null,
     "hash": "e50609fd0a24414a28f80a85713879da35cfc1b5d63e08a99c0749a6b6944b84",
     "quote": "使用 Odoo 库存 中的库存报告，可查看所有存储产品的详细清单，包括已预订、已购买和在途的产品，以及已交付给客户的产品。",
     "passage": "D3.1"
    },
    {
     "kind": "case",
     "url": "https://www.odoo.com/blog/customer-reviews-6/renubox-and-odoo-building-a-single-source-of-truth-2579",
     "title": "RENUBOX and Odoo: building a single source of truth",
     "query": "wholesale",
     "year": null,
     "hash": "38d95481feb860d14ad9082c0f385a31d54d070686e3c6ce9813cf6a19bc834b",
     "quote": "Integrated webshop: The RENUBOX webshop sends customers and orders into Odoo automatically through an API, with stock and payments kept in sync.",
     "passage": "D2.5"
    }
   ],
   "example": {
    "ref": 0,
    "text": "DL Wholesale 把网上商店和库存连接起来，让买家看到更新后的货量。这里先让店员查询同一份已确认余量。网页展示本身不能保证两人同时下单时不超卖。"
   },
   "plans": [
    {
     "title": "共享库存看板助手",
     "why": "原文提及库存报告可查看已预订和在途产品，本方案仅借鉴其集中展示思路，不支持自动扣减。",
     "owner": "仓库管理员",
     "input": "同一时点导出的库存、已预留明细和商品编号",
     "flow": "按仓库、商品编号合并，在实物量中扣除尚未出库的预留量。如原表已扣除，不再重复扣。缺编号或更新时间不一致的行单列，交库管确认。",
     "test": "重演撞单与取消。看板余量要能按原单还原，异常行不能显示为可售。看板只供核对，仍须由专人确认。",
     "work": [
      "设计合并规则与高亮逻辑",
      "编写脚本处理文件合并",
      "人工核对标记准确性"
     ],
     "parts": [
      1,
      2,
      1
     ],
     "ref": 1,
     "fact": "T1"
    },
    {
     "title": "预占登记簿助手",
     "why": "原文提到订单自动同步保持库存同步，本方案简化为人工登记预占，不涉及接口开发。",
     "owner": "销售内勤",
     "input": "店员提交的商品编号、预留量和申请时间",
     "flow": "按提交时间列出请求，展示已确认预留和待处理冲突。由内勤逐笔确认或释放，不允许店员各自承诺。",
     "test": "验证所有已登记预占的商品在最终出库时是否有对应记录，能否还原交易过程。",
     "work": [
      "制定登记格式与规范",
      "搭建简易在线表单",
      "培训店员即时录入"
     ],
     "parts": [
      1,
      2,
      1
     ],
     "ref": 2,
     "fact": "T1"
    },
    {
     "title": "过期库存提醒助手",
     "why": "原文强调实时库存可用性，本方案通过定期比对发现差异，非实时监控，需人工介入。",
     "owner": "运营主管",
     "input": "两个仓库各自的库存导出文件",
     "flow": "对照每张表的导出时间与之后的预留流水，列出尚未反映的新占用。主管复查后才更新共享副本。",
     "test": "插入一笔晚于导出时间的预留。若仍显示可售就暂停使用，退回逐笔确认。",
     "work": [
      "确认各表时间字段",
      "生成未反映的占用明细",
      "重放晚到和撤销记录"
     ],
     "parts": [
      1,
      3,
      1
     ],
     "ref": 0,
     "fact": "T2"
    }
   ],
   "audit": {
    "log": [
     {
      "round": 1,
      "kind": "case",
      "query": "wholesale",
      "read": 2,
      "found": 2
     },
     {
      "round": 1,
      "kind": "guide",
      "query": "库存预占",
      "read": 2,
      "found": 2
     },
     {
      "round": 1,
      "kind": "method",
      "query": "多仓库实时同步",
      "read": 2,
      "found": 2
     },
     {
      "round": 2,
      "kind": "guide",
      "query": "库存预留",
      "read": 0,
      "found": 2
     }
    ],
    "attempted": 6,
    "read": 6,
    "reason": "达到两轮检索上限",
    "limits": {
     "rounds": 2,
     "queries": 6,
     "documents": 12,
     "seconds": 28,
     "reportSeconds": 62
    },
    "goal": "寻找适用于小家电批发场景的、支持多仓库实时库存扣减或预占的低成本软件功能配置指南及同类企业案例。",
    "criteria": "优先核实实际操作与复核方法。筛出至少两份不同原文，且覆盖不同资料类型、有相近企业案例、通过相关性判断时提前停止。到上限仍不足两份则不出正式报告。",
    "gap": "缺多仓库间调拨或预占的具体配置步骤，及防止超卖的并发控制机制说明。",
    "seconds": 7.8,
    "kept": 3
   },
   "at": 1797604272324,
   "model": "qwen3.8-flash",
   "protocol": "open1",
   "review": "基于在线实测快照编辑，保留原始引文与检索记录。方案经整理，工时沿用初估，实施前需重估。"
  }
 },
 {
  "name": "青梭制衣厂",
  "industry": 1,
  "scene": "来料漏检色差，交货前才返工",
  "turns": [
   "我们做服装代工，布料色差全靠师傅肉眼看，返工多；客户也催交货。但根子是来料验收时没发现色差。",
   "有一批验收照片和返工记录，可以在电脑上脱敏使用。"
  ],
  "result": {
   "title": "先查来料照片能不能看出色差",
   "problem": "来料验收依赖人工肉眼判断色差，导致漏检引发后续返工。",
   "reason": "催交货是眼下的压力。若能把色差问题提前到收货时复核，才有机会避免带着问题进入后续工序。照片是否保留真实色差尚待验证。",
   "experiment": "在电脑上找出同批次的验收照片与返工记录。先遮住结果，请师傅标记需复查的部位，再揭开记录对照。找不到对应批次的照片另放。",
   "gate": "若照片清晰且能稳定复现肉眼判定差异，则继续；否则需重新采集样本。",
   "avoid": "暂不采购硬件或开发自动拦截系统，因缺乏具体判定标准和设备联动配置。",
   "unknown": "验收照片能否对应批次，是否有客户认可的实物色样和一致的观察条件。",
   "fact": "T1",
   "sources": [
    {
     "kind": "guide",
     "url": "https://www.odoo.com/documentation/18.0/zh_CN/applications/inventory_and_mrp/quality/quality_check_types/picture_check.html",
     "title": "拍照质量检查¶",
     "query": "质量检查",
     "year": null,
     "hash": "0fc2f03e60c0c294966c206ccced59751a45404ead87853346c3fb2cfa029094",
     "quote": "在 Odoo *质量*中，*拍照*检查是创建新质量检查或质量控制点（QCP）时可以选择的质量检查类型之一。",
     "passage": "D2.1"
    },
    {
     "kind": "guide",
     "url": "https://www.odoo.com/documentation/18.0/zh_CN/applications/inventory_and_mrp/quality/quality_management/quality_checks.html",
     "title": "质量检查¶",
     "query": "质量检查",
     "year": null,
     "hash": "3860d3a47c798fb670d9c8353ba2a3ed25e9e019efd27d75731e3a1705b4846d",
     "quote": "使用质量控制点（QCP）可以定期自动创建质量检查。",
     "passage": "D1.3"
    }
   ],
   "plans": [
    {
     "title": "拍照质检流程助手",
     "why": "原文支持在系统中创建拍照检查类型，但未提供色差算法细节。",
     "owner": "质检员",
     "input": "来料实拍照片、标准色样图",
     "flow": "在本地表里按到货批次创建拍照待办，检查附件是否齐全。师傅核对实物和色样，手动填写判定。",
     "test": "故意漏掉一张照片，任务应退回补拍。判定仍由师傅签字，资料不全不能当作合格。",
     "work": [
      "定义拍照检查字段",
      "配置手动录入界面",
      "核对记录完整性"
     ],
     "parts": [
      1,
      3,
      1
     ],
     "ref": 0,
     "fact": "T1"
    },
    {
     "title": "定期抽检触发助手",
     "why": "原文提及质量控制点可定期自动创建检查，适用于批量来料场景。",
     "owner": "生产计划员",
     "input": "到货清单和质检负责人确认的抽检规则",
     "flow": "导入到货表，按确认的规则生成复检任务。负责人核对后分给师傅。没有规则的供应商交人工确认。",
     "test": "生成的任务是否与计划匹配，能否还原触发逻辑。",
     "work": [
      "设定抽检触发条件",
      "开发任务生成逻辑",
      "验证任务准确性"
     ],
     "parts": [
      2,
      4,
      1
     ],
     "ref": 1,
     "fact": "T1"
    },
    {
     "title": "返工照片复盘助手",
     "why": "拍照可以纳入质检记录。照片能否展示实际色差，还得由师傅用实物验证。",
     "owner": "质检负责人",
     "input": "脱敏照片、批次号和返工记录",
     "flow": "在本机按批次配对照片与返工记录。先展示照片，师傅标出疑点后才展开返工原因。漏检、错配和缺图分别列出。",
     "test": "选出师傅原先漏掉的批次，检查能否追到实物。照片与实物不一致时只留档，不用照片放行。",
     "work": [
      "梳理批次与返工标记",
      "开发照片配对和遮挡复核页",
      "核对原单并检查错配"
     ],
     "parts": [
      3,
      6,
      2
     ],
     "ref": 0,
     "fact": "T2"
    }
   ],
   "audit": {
    "log": [
     {
      "round": 1,
      "kind": "case",
      "query": "textile-inspection",
      "read": 0,
      "failed": true
     },
     {
      "round": 1,
      "kind": "guide",
      "query": "质量检查",
      "read": 2,
      "found": 2
     },
     {
      "round": 1,
      "kind": "method",
      "query": "IoT设备接入",
      "read": 2,
      "found": 2
     },
     {
      "round": 2,
      "kind": "case",
      "query": "fabric-color-detection",
      "read": 0,
      "failed": true
     },
     {
      "round": 2,
      "kind": "paper",
      "query": "color-constancy",
      "read": 2,
      "found": 2
     }
    ],
    "attempted": 6,
    "read": 6,
    "reason": "达到两轮检索上限",
    "limits": {
     "rounds": 2,
     "queries": 6,
     "documents": 12,
     "seconds": 28,
     "reportSeconds": 62
    },
    "goal": "找到利用图像识别进行布料色差检测的行业案例、技术原理摘要，以及Odoo中质检或IoT集成操作指南",
    "criteria": "优先核实实际操作与复核方法。筛出至少两份不同原文，且覆盖不同资料类型、有相近企业案例、通过相关性判断时提前停止。到上限仍不足两份则不出正式报告。",
    "gap": "缺布料色差具体判定标准及IoT设备与Odoo质检数据联动配置步骤。",
    "seconds": 16.6,
    "kept": 3
   },
   "at": 1797604184256,
   "model": "qwen3.8-flash",
   "protocol": "open1",
   "review": "基于在线实测快照编辑，保留原始引文与检索记录。方案经整理，工时沿用初估，实施前需重估。"
  }
 },
 {
  "name": "南枝花店",
  "industry": 0,
  "scene": "节前花材调拨，先救哪家店",
  "turns": [
   "我们经营连锁花店，节日前鲜花损耗高。各店把预订和现货分开记在表格，采购看不出哪种花该先调拨。",
   "预算三千元，希望先用现有表格。"
  ],
  "result": {
   "title": "先把预订缺口和可调余量摆在一起",
   "problem": "预订与现货数据分离导致采购无法直观判断节日前鲜花调拨优先级，造成损耗。",
   "reason": "同一款花，有的店看起来有现货，其实已经被预订。采购要先分清哪些能调、哪些不能动，才有依据安排车辆。",
   "experiment": "复制同一交付日的预订和现货表，按门店、品种、规格对齐。用可用现货减去未交付预订，负数标为缺口，正数请店长核实能否调出。已扣减的预订不重复扣。",
   "gate": "若人工能在副本中快速圈出需优先调拨的花材，且无需额外软件许可，则继续；否则退回纯人工沟通。",
   "avoid": "先不做销量预测和自动调拨。能否调货还要核对花材状态和最迟送达时间。",
   "unknown": "各门店表格格式是否完全一致，能否直接合并而不需大量清洗。",
   "fact": "T1",
   "sources": [
    {
     "kind": "method",
     "url": "https://learn.microsoft.com/zh-cn/power-bi/create-reports/desktop-conditional-table-formatting",
     "title": "在表格和矩阵中应用条件格式",
     "query": "conditional formatting data bars",
     "year": null,
     "hash": "f989f90ac846ce058159c7c04113650c46a01a75c25544dbbb4c57564cefb91b",
     "quote": "通过向表和矩阵应用自定义颜色、数据条、图标甚至 Web 链接，可以一目了然地突出显示趋势、离群值和关键见解。",
     "passage": "D8.5"
    },
    {
     "kind": "method",
     "url": "https://learn.microsoft.com/zh-cn/power-query/get-data-experience",
     "title": "Power Query 的获取数据体验概述",
     "query": "excel power query merge",
     "year": null,
     "hash": "e14ef5087ab0b63d42e7142a24717329c3c236647f63324ddda8172890c7d4b3",
     "quote": "转换数据后，使用相应产品中的特定命令来保存并加载数据：在 Excel 中使用 关闭并加载，在 Power BI Desktop 中使用 关闭并应用，在 Power Query Online 中使用 保存并关闭，或者在 Analysis Services 中使用 导入 或 关闭并应用。",
     "passage": "D3.3"
    },
    {
     "kind": "guide",
     "url": "https://www.odoo.com/documentation/18.0/zh_CN/applications/inventory_and_mrp/inventory/warehouses_storage/replenishment/reordering_rules.html",
     "title": "重新排序规则",
     "query": "inventory reorder rules",
     "year": null,
     "hash": "b85e236490269778d0fc34b22a1b1f85d2ef5c65f7445682bc5489c82c312f17",
     "quote": "具体做法是指定库存不得低于的最低数量和不得超过的最高数量。",
     "passage": "D6.2"
    }
   ],
   "plans": [
    {
     "title": "预订缺口标记助手",
     "why": "原文仅支持通过颜色突出显示趋势和离群值，不支持自动计算调拨量或生成订单。",
     "owner": "门店店长",
     "input": "包含预订数和现货数的原始表格",
     "flow": "把交付日前的缺口和待确认余量分列，用表格颜色和文字标记，标出缺品种、数量或单位的行，交店长核对。",
     "test": "拿已交付、已取消和尚未交付的预订逐笔核算。若缺口与店长手算不符，暂停使用并核查重复扣减。",
     "work": [
      "定义高低库存的颜色规则",
      "配置Excel条件格式功能",
      "核对标记与实际库存"
     ],
     "parts": [
      1,
      2,
      1
     ],
     "ref": 0,
     "fact": "T1"
    },
    {
     "title": "Power Query整合助手",
     "why": "原文提及使用特定命令保存并加载数据，但未提供针对鲜花调拨的具体转换步骤或公式。",
     "owner": "总部运营专员",
     "input": "各分店上传的统一格式CSV或Excel文件",
     "flow": "打开Excel获取数据功能，选择多个文件合并，在编辑器中删除无关列，保留花名、预订、现货，加载到新工作表。",
     "test": "验证合并后的总行数是否与源文件之和一致，无重复或丢失记录。",
     "work": [
      "统一各店表格字段名称",
      "编写查询合并基础逻辑",
      "比对合并前后数据总量"
     ],
     "parts": [
      2,
      4,
      2
     ],
     "ref": 1,
     "fact": "T2"
    },
    {
     "title": "调拨顺序助手",
     "why": "原文仅说明指定最低最高数量作为重新排序规则，未涉及自动化系统或具体算法实现。",
     "owner": "采购经理",
     "input": "核实过的缺口、交付时间、可调量与门店保留量",
     "flow": "先按承诺交付时间列出缺货门店，匹配能按时送达且调后仍够用的门店。采购核实花材品相和运送条件，再决定是否调货。",
     "test": "手工重放一次节前调拨，查看是否占用了其他订单的花。无法核对保留量或送达时间的交给采购判断。",
     "work": [
      "核对门店最低保留量",
      "生成调拨顺序及冲突提示",
      "采购回放历史订单"
     ],
     "parts": [
      1,
      3,
      1
     ],
     "ref": 2,
     "fact": "T1"
    }
   ],
   "audit": {
    "log": [
     {
      "round": 1,
      "kind": "case",
      "query": "florist",
      "read": 1,
      "found": 1
     },
     {
      "round": 1,
      "kind": "method",
      "query": "excel power query merge",
      "read": 2,
      "found": 2
     },
     {
      "round": 1,
      "kind": "paper",
      "query": "perishable inventory allocation spreadsheet",
      "read": 2,
      "found": 2
     },
     {
      "round": 2,
      "kind": "guide",
      "query": "inventory reorder rules",
      "read": 2,
      "found": 2
     },
     {
      "round": 2,
      "kind": "method",
      "query": "conditional formatting data bars",
      "read": 2,
      "found": 2
     }
    ],
    "attempted": 9,
    "read": 9,
    "reason": "达到两轮检索上限",
    "limits": {
     "rounds": 2,
     "queries": 6,
     "documents": 12,
     "seconds": 28,
     "reportSeconds": 62
    },
    "goal": "找到无需额外软件许可、能整合预订与现货库存并输出调拨建议的轻量级操作方案或模板",
    "criteria": "优先核实实际操作与复核方法。筛出至少两份不同原文，且覆盖不同资料类型、有相近企业案例、通过相关性判断时提前停止。到上限仍不足两份则不出正式报告。",
    "gap": "缺Excel中基于库存阈值自动计算调拨优先级的具体公式或步骤，需补充表格逻辑实现方法。",
    "seconds": 9.5,
    "kept": 4
   },
   "at": 1797604274847,
   "model": "qwen3.8-flash",
   "protocol": "open1",
   "review": "基于在线实测快照编辑，保留原始引文与检索记录。方案经整理，工时沿用初估，实施前需重估。"
  }
 }
];

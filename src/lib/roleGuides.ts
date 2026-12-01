export type GuideRoleKey = "ADMIN" | "ACCOUNTANT" | "SALES" | "IT" | "LANDLORD" | "MARKETING";

export interface RoleOperationStep {
  step: number;
  title: string;
  detail: string;
  route?: string;
}

export interface RoleGuideProfile {
  role: GuideRoleKey;
  title: string;
  badge: string;
  gradient: string;
  summary: string;
  responsibilities: string[];
  workflowSteps: RoleOperationStep[];
  dailyChecklist: string[];
  coordinationNotes: string[];
}

export interface PageGuideInfo {
  pathPrefix: string;
  title: string;
  roleTags: GuideRoleKey[];
  purpose: string;
  howToUse: string[];
  tips: string[];
}

export const ROLE_GUIDES: Record<GuideRoleKey, RoleGuideProfile> = {
  ADMIN: {
    role: "ADMIN",
    title: "Ban Giám Đốc (ADMIN)",
    badge: "Điều hành toàn hệ thống",
    gradient: "from-violet-600 via-indigo-600 to-purple-700",
    summary:
      "Quản trị tổng thể tài chính, dòng tiền thu/chi, nhân sự, tuyển dụng, phê duyệt ngân sách và kiểm soát nhật ký hệ thống NDAHOME.",
    responsibilities: [
      "Theo dõi bức tranh dòng tiền Tổng Thu – Tổng Chi – Lợi nhuận ròng theo tháng/quý trên Dashboard.",
      "Phê duyệt hoặc yêu cầu chỉnh sửa các Đề xuất Chi, Ngân sách phòng ban và Hồ sơ ứng tuyển.",
      "Quản lý danh sách nhân sự, phân quyền chi tiết từng phòng ban và theo dõi Nhật ký kiểm toán (Audit Log).",
      "Sử dụng Trợ lý AI Dữ liệu để hỏi nhanh số liệu doanh thu, công nợ, top nhân sự/sales và tạo việc tự động.",
    ],
    workflowSteps: [
      {
        step: 1,
        title: "Kiểm tra Tổng quan & Cảnh báo đầu ngày",
        detail: "Xem doanh thu, chi phí, công nợ quá hạn và thông báo chờ duyệt tại Trang chủ.",
        route: "/",
      },
      {
        step: 2,
        title: "Duyệt Đề xuất Chi & Ngân sách",
        detail: "Vào mục Phê duyệt & Ngân sách để duyệt hoặc từ chối các khoản chi phát sinh từ các phòng ban.",
        route: "/approvals",
      },
      {
        step: 3,
        title: "Đánh giá Hồ sơ ứng tuyển & Nhân sự",
        detail: "Xem điểm AI chấm CV tại Hồ sơ ứng tuyển, xếp lịch phỏng vấn Online/Offline và quản lý nhân viên.",
        route: "/applications",
      },
      {
        step: 4,
        title: "Kiểm tra Thu – Chi, Lương & Audit Log",
        detail: "Đối soát sổ Thu Chi, duyệt bảng lương hoa hồng cuối tháng và rà soát lịch sử thao tác.",
        route: "/audit",
      },
    ],
    dailyChecklist: [
      "Kiểm tra mục Đề xuất chờ duyệt mỗi sáng/chiều.",
      "Theo dõi biểu đồ Thu – Chi & Công nợ chưa thu trên Dashboard.",
      "Xem báo cáo tuyển dụng & tin nhắn nhóm công ty.",
    ],
    coordinationNotes: [
      "Phối hợp với Kế toán để chốt sổ Thu – Chi và chi trả lương/hoa hồng đúng hạn.",
      "Phối hợp với Sales & Chủ trọ về tiến độ lấp đầy phòng và doanh thu cọc.",
    ],
  },
  ACCOUNTANT: {
    role: "ACCOUNTANT",
    title: "Phòng Kế Toán (ACCOUNTANT)",
    badge: "Tài chính & Lương",
    gradient: "from-emerald-600 via-teal-600 to-cyan-600",
    summary:
      "Chịu trách nhiệm hạch toán Thu – Chi, đối soát chứng từ hóa đơn, quản lý công nợ, dự toán ngân sách và tính lương + hoa hồng nhân viên.",
    responsibilities: [
      "Ghi nhận đầy đủ phiếu Thu, phiếu Chi, hóa đơn chứng từ đính kèm và phân loại danh mục chính xác.",
      "Theo dõi các khoản Công nợ chưa thanh toán, đối soát tiền cọc/hoa hồng từ Sales và Chủ trọ.",
      "Lập và theo dõi Ngân sách phòng ban, cảnh báo vượt định mức chi.",
      "Tổng hợp công, thưởng/phạt, hoa hồng và xuất Bảng lương hàng tháng.",
    ],
    workflowSteps: [
      {
        step: 1,
        title: "Hạch toán & Kiểm tra Sổ Thu – Chi",
        detail: "Nhập giao dịch mới hoặc dùng tính năng Quét chứng từ OCR, kiểm tra trạng thái Đã thu / Công nợ.",
        route: "/finance",
      },
      {
        step: 2,
        title: "Đối soát Hợp đồng Sales & Tiền cọc",
        detail: "Kiểm tra doanh thu công ty và khoản phải trả chủ trọ từ các hợp đồng đặt cọc mới.",
        route: "/sales",
      },
      {
        step: 3,
        title: "Theo dõi Ngân sách & Đề xuất Chi",
        detail: "Cập nhật ngân sách tháng và kiểm tra chứng từ của các đề xuất đã được Giám đốc duyệt.",
        route: "/budgets",
      },
      {
        step: 4,
        title: "Chốt Chấm công & Bảng lương cuối tháng",
        detail: "Tổng hợp ngày công, phụ cấp, hoa hồng Sales để chốt lương và xuất Excel.",
        route: "/payroll",
      },
    ],
    dailyChecklist: [
      "Đối chiếu giao dịch ngân hàng với phiếu Thu – Chi trong ngày.",
      "Kiểm tra chứng từ ảnh hóa đơn trên các khoản chi mới.",
      "Cập nhật trạng thái thanh toán công nợ khi khách/đối tác chuyển khoản.",
    ],
    coordinationNotes: [
      "Xác nhận tiền cọc vào tài khoản công ty giúp Sales kích hoạt hợp đồng kịp thời.",
      "Nhận bảng chấm công từ nhân sự và gửi Giám đốc duyệt chi lương.",
    ],
  },
  SALES: {
    role: "SALES",
    title: "Phòng Kinh Doanh (SALES)",
    badge: "Khách hàng & Hợp đồng",
    gradient: "from-sky-600 via-blue-600 to-indigo-600",
    summary:
      "Tìm kiếm khách thuê phòng, chăm sóc CRM, dẫn khách xem phòng, lập hợp đồng đặt cọc – thuê phòng và theo dõi KPI hoa hồng.",
    responsibilities: [
      "Cập nhật khách hàng tiềm năng (Lead), lịch hẹn xem phòng và trạng thái chăm sóc trên CRM.",
      "Kiểm tra giỏ phòng trống/sắp trống, mức giá và chính sách hoa hồng theo thời hạn 6 hoặc 12 tháng.",
      "Lập hợp đồng đặt cọc/thuê phòng, tải ảnh chứng từ chuyển khoản và xuất Phiếu thu cọc PDF cho khách.",
      "Theo dõi tiến độ KPI cá nhân, bảng xếp hạng Top Sales và mức hoa hồng thực nhận.",
    ],
    workflowSteps: [
      {
        step: 1,
        title: "Tiếp nhận & Chăm sóc khách trên CRM",
        detail: "Thêm khách hàng mới, ghi chú nhu cầu quận/tầm giá và hẹn lịch đi xem phòng.",
        route: "/sales",
      },
      {
        step: 2,
        title: "Kiểm tra phòng trống & Dẫn khách xem",
        detail: "Xem danh sách phòng còn trống, tiện ích, thông tin chống ngập và báo giá cho khách.",
        route: "/sales",
      },
      {
        step: 3,
        title: "Chốt cọc & Tạo Hợp đồng",
        detail: "Nhập thông tin khách (Họ tên, SĐT, CCCD), chọn phòng, thời hạn, đính kèm ảnh chuyển khoản và xuất Phiếu cọc PDF.",
        route: "/sales",
      },
      {
        step: 4,
        title: "Chấm công & Theo dõi Hoa hồng",
        detail: "Thực hiện chấm công hàng ngày và theo dõi tổng hoa hồng chốt deal trên trang Kinh doanh / Lương.",
        route: "/attendance",
      },
    ],
    dailyChecklist: [
      "Chấm công đầu giờ & cập nhật trạng thái khách hẹn hôm nay.",
      "Gửi ảnh chứng từ chuyển khoản ngay khi khách cọc giữ phòng.",
      "Báo lại Chủ trọ khi khách chuẩn bị dọn vào nhận phòng.",
    ],
    coordinationNotes: [
      "Phối hợp chặt với Chủ trọ để nắm chính xác phòng trống/sắp trống.",
      "Phối hợp với Kế toán để xác nhận tiền cọc và tính hoa hồng cuối kỳ.",
    ],
  },
  LANDLORD: {
    role: "LANDLORD",
    title: "Chủ Trọ & Quản Lý Phòng Trọ (LANDLORD)",
    badge: "Vận hành Nhà trọ",
    gradient: "from-amber-500 via-orange-500 to-rose-500",
    summary:
      "Quản lý toàn bộ tòa nhà/phòng trọ, tình trạng phòng trống/đã thuê, chốt chỉ số Điện – Nước – Phí dịch vụ, quản lý hóa đơn, cấp mã QR bảo mật cho khách thuê và xử lý sự cố.",
    responsibilities: [
      "Cập nhật trạng thái phòng (Trống / Sắp trống / Đã đặt cọc / Đã thuê) và thông tin tiện ích phòng.",
      "Chốt tiền phòng, Điện (4.000đ/kWh), Nước (100.000đ/người hoặc đồng hồ m³), Phí dịch vụ (200.000đ/phòng) hàng tháng.",
      "Cấp mã QR bảo mật cho từng phòng Đã thuê để khách tự xem hợp đồng xác nhận & hóa đơn bằng đúng SĐT đăng ký.",
      "Quản lý tạm trú cư dân, xử lý báo hỏng từ khách thuê và quyết toán khi khách trả phòng.",
    ],
    workflowSteps: [
      {
        step: 1,
        title: "Quản lý Phòng & Cấp QR Khách thuê",
        detail: "Vào Cổng Chủ trọ & Phòng để xem phòng trống, xác nhận nhận phòng, xem Hợp đồng và mở mã QR bảo mật cho khách thuê.",
        route: "/landlord",
      },
      {
        step: 2,
        title: "Ghi chỉ số Điện – Nước & Xuất Hóa đơn",
        detail: "Chọn phòng để ghi Điện (4.000đ/kWh), Nước (100.000đ/người), Phí DV (200.000đ/phòng), tải ảnh đồng hồ (dùng Khoanh số) và xuất PDF.",
        route: "/landlord/utilities",
      },
      {
        step: 3,
        title: "Tra cứu Toàn bộ Hóa đơn & Thu tiền",
        detail: "Vào Toàn bộ Hóa đơn ĐN để lọc theo tên phòng, tên khách, tháng, quận; đánh dấu Đã thu hoặc gửi phiếu qua Zalo/Email.",
        route: "/landlord/utilities/bills",
      },
      {
        step: 4,
        title: "Vận hành Cư dân, Tạm trú & Sự cố",
        detail: "Cập nhật danh sách cư dân khai báo tạm trú, xử lý các sự cố khách báo qua QR và quyết toán trả phòng.",
        route: "/landlord/operations",
      },
    ],
    dailyChecklist: [
      "Kiểm tra thông báo khách báo sự cố hoặc phòng sắp hết hạn hợp đồng.",
      "Đầu tháng (ngày 1–5): Chốt chỉ số Điện – Nước và gửi phiếu thu cho từng phòng.",
      "Cập nhật trạng thái Đã thu ngay khi khách chuyển khoản tiền phòng.",
    ],
    coordinationNotes: [
      "Khi phòng có khách thuê mới từ Sales, xác nhận bàn giao phòng để kích hoạt mã QR bảo mật cho khách.",
      "Mã QR chỉ mở được khi nhập đúng SĐT khách thuê đã đăng ký hợp đồng của phòng đó.",
    ],
  },
  IT: {
    role: "IT",
    title: "Phòng Kỹ Thuật / IT (IT)",
    badge: "Hệ thống & Hạ tầng",
    gradient: "from-cyan-600 via-sky-600 to-blue-700",
    summary:
      "Vận hành hạ tầng phần mềm, bảo trì thiết bị công ty/nhà trọ, quản lý tài khoản, bảo mật phân quyền và xử lý ticket hỗ trợ kỹ thuật.",
    responsibilities: [
      "Tiếp nhận và xử lý yêu cầu hỗ trợ kỹ thuật, lỗi phần mềm, tài khoản hoặc thiết bị nội bộ.",
      "Kiểm tra trạng thái hệ thống, sao lưu dữ liệu và phối hợp kiểm thử các tính năng mới.",
      "Hỗ trợ phòng ban sử dụng hệ thống NDAHOME, OCR và các công cụ nội bộ.",
    ],
    workflowSteps: [
      {
        step: 1,
        title: "Kiểm tra Ticket & Yêu cầu Hỗ trợ",
        detail: "Vào trang Phòng IT để xem các yêu cầu sửa chữa, cấp quyền hoặc sự cố kỹ thuật đang mở.",
        route: "/it",
      },
      {
        step: 2,
        title: "Xử lý & Cập nhật Tiến độ",
        detail: "Cập nhật trạng thái Đang xử lý / Hoàn thành và ghi chú phương án khắc phục.",
        route: "/it",
      },
      {
        step: 3,
        title: "Chấm công & Đề xuất mua thiết bị",
        detail: "Thực hiện chấm công hàng ngày và gửi Đề xuất Chi nếu cần mua linh kiện/dịch vụ.",
        route: "/approvals",
      },
      {
        step: 4,
        title: "Trao đổi qua Nhóm chat công ty",
        detail: "Phối hợp nhanh với các phòng ban qua Nhóm chat nội bộ hoặc Trợ lý AI.",
        route: "/chat",
      },
    ],
    dailyChecklist: [
      "Kiểm tra ticket kỹ thuật mới phát sinh.",
      "Theo dõi cảnh báo hệ thống & hỗ trợ nhân sự mới đăng nhập.",
      "Chấm công đầy đủ mỗi ngày.",
    ],
    coordinationNotes: [
      "Phối hợp với Ban Giám đốc khi có yêu cầu thay đổi phân quyền hoặc nâng cấp tính năng.",
    ],
  },
  MARKETING: {
    role: "MARKETING",
    title: "Phòng Marketing (MARKETING)",
    badge: "Truyền thông & Nguồn khách",
    gradient: "from-pink-600 via-rose-500 to-orange-500",
    summary:
      "Quản lý chiến dịch quảng cáo, hình ảnh phòng trọ, nội dung truyền thông thu hút khách thuê và đo lường hiệu quả lead chuyển về Sales.",
    responsibilities: [
      "Lên kế hoạch chiến dịch truyền thông, bài đăng phòng trọ trên Facebook, TikTok, Zalo.",
      "Theo dõi ngân sách quảng cáo, chi phí trên mỗi khách hàng tiềm năng (CPL) và tỷ lệ chuyển đổi.",
      "Phối hợp với Sales để tối ưu khu vực/quận đang có nhiều phòng trống cần đẩy nhanh.",
    ],
    workflowSteps: [
      {
        step: 1,
        title: "Kiểm tra Chiến dịch & Ngân sách",
        detail: "Theo dõi các chiến dịch đang chạy, chi phí và lượng khách quan tâm tại trang Marketing.",
        route: "/marketing",
      },
      {
        step: 2,
        title: "Đề xuất Ngân sách & Chi phí Quảng cáo",
        detail: "Gửi đề xuất duyệt ngân sách quảng cáo mới qua mục Phê duyệt & Ngân sách.",
        route: "/approvals",
      },
      {
        step: 3,
        title: "Chấm công & Phối hợp Nhóm chat",
        detail: "Chấm công hàng ngày và gửi thông tin phòng trống nổi bật sang nhóm Sales.",
        route: "/chat",
      },
    ],
    dailyChecklist: [
      "Kiểm tra hiệu quả chiến dịch và chi phí quảng cáo ngày.",
      "Cập nhật phòng mới trống từ Sales/Chủ trọ để đăng bài kịp thời.",
    ],
    coordinationNotes: [
      "Phối hợp với Sales để đo lường chất lượng Lead theo từng khu vực.",
    ],
  },
};

export const PAGE_GUIDES: PageGuideInfo[] = [
  {
    pathPrefix: "/landlord/utilities/bills",
    title: "Toàn bộ Hóa đơn Điện – Nước & Bộ lọc",
    roleTags: ["LANDLORD"],
    purpose: "Tra cứu tất cả hóa đơn Điện – Nước toàn hệ thống, lọc nhanh và xuất báo cáo.",
    howToUse: [
      "Nhập tên phòng, tên tòa nhà, tên khách thuê hoặc SĐT vào ô Tìm kiếm để lọc ngay lập tức.",
      "Chọn lọc theo Quận, Tháng hoặc Trạng thái (Chưa thu / Quá hạn / Đã thu).",
      "Bấm trực tiếp vào nhãn trạng thái (Chờ thu / Đã thu) để cập nhật nhanh tình trạng thu tiền.",
      "Dùng các nút thao tác: Gửi (Email/Copy Zalo), Sửa (mở sang trang Ghi Điện-Nước), Xóa, PDF hoặc Xuất Excel.",
    ],
    tips: [
      "Trang này chỉ tài khoản Quản lý phòng trọ (Chủ trọ) mới xem được.",
      "Khi xuất PDF có thể tick chọn kèm ảnh đồng hồ Điện hoặc ảnh đồng hồ Nước.",
    ],
  },
  {
    pathPrefix: "/landlord/utilities",
    title: "Ghi Điện – Nước & Tiền phòng",
    roleTags: ["LANDLORD"],
    purpose: "Chốt chỉ số Điện – Nước hàng tháng theo từng phòng hoặc nhập nhanh cả dãy trọ.",
    howToUse: [
      "Chọn Phòng & Tháng chốt: hệ thống tự điền giá phòng, đơn giá Điện (4.000đ/kWh), Nước (100.000đ/người) và Phí DV (200.000đ/phòng).",
      "Tải ảnh đồng hồ Điện Cũ/Mới: nếu ảnh chụp xa hoặc dính chữ nhãn, bấm nút Khoanh số để kéo khung sát dãy số và quét chuẩn.",
      "Với tiền Nước: mặc định tính theo đầu người (100.000đ × số người); nếu phòng có đồng hồ nước riêng, bấm nút 'Theo đồng hồ (m³)'.",
      "Xem trước hóa đơn bên phải, bấm Lưu để lưu lịch sử. Khung Lịch sử bên dưới tự động hiện đúng phòng bạn đang chọn.",
    ],
    tips: [
      "Có thể chuyển sang tab '2. Nhập nhanh cả dãy trọ' để nhập cùng lúc nhiều phòng trong 1 tòa nhà.",
      "Bấm 'Xem toàn bộ Hóa đơn & Bộ lọc →' để mở trang tra cứu tất cả các phòng.",
    ],
  },
  {
    pathPrefix: "/landlord/pricing",
    title: "Bảng giá Điện – Nước Bậc thang",
    roleTags: ["LANDLORD"],
    purpose: "Cài đặt khung giá điện/nước bậc thang nếu tòa nhà áp dụng tính giá lũy tiến.",
    howToUse: [
      "Chỉnh mức kWh / m³ và đơn giá tương ứng cho từng bậc.",
      "Bấm Lưu cấu hình để áp dụng khi chọn chế độ 'Bảng giá bậc thang' ở trang Ghi Điện – Nước.",
    ],
    tips: ["Nếu thu đồng giá 4.000đ/kWh và 100.000đ/người thì giữ chế độ 'Đơn giá cố định' ở trang Ghi Điện – Nước."],
  },
  {
    pathPrefix: "/landlord/operations",
    title: "Cư dân, Tạm trú & Vận hành",
    roleTags: ["LANDLORD"],
    purpose: "Quản lý danh sách cư dân khai báo tạm trú, xử lý báo hỏng từ khách và quyết toán trả phòng.",
    howToUse: [
      "Thêm thông tin cư dân (CCCD, biển số xe, mã thẻ) và đánh dấu trạng thái Đã khai báo tạm trú.",
      "Theo dõi danh sách Sự cố do khách gửi từ mã QR và bấm Đã sửa khi hoàn tất.",
      "Thực hiện quyết toán tiền cọc & chi phí phát sinh khi khách trả phòng.",
    ],
    tips: ["Kiểm tra mục Sự cố thường xuyên để xử lý kịp thời cho khách thuê."],
  },
  {
    pathPrefix: "/landlord",
    title: "Cổng Chủ trọ & Quản lý Phòng",
    roleTags: ["LANDLORD"],
    purpose: "Quản lý tòa nhà, danh sách phòng, hợp đồng thuê và cấp mã QR bảo mật cho từng phòng.",
    howToUse: [
      "Lọc phòng theo tòa nhà, trạng thái (Trống / Sắp trống / Đã đặt cọc / Đã thuê) hoặc mức độ an toàn ngập.",
      "Bấm 'Xem HĐ' để kiểm tra chi tiết hợp đồng, chứng từ đính kèm hoặc in Phiếu xác nhận.",
      "Với phòng Đã thuê, bấm nút 'QR Khách thuê' để lấy mã QR riêng của phòng gửi cho khách (chỉ đúng SĐT khách thuê phòng đó mới mở được).",
    ],
    tips: ["Nên lấy mã QR từ link web Vercel chính thức để điện thoại khách quét và mở trực tiếp."],
  },
  {
    pathPrefix: "/finance",
    title: "Quản lý Thu – Chi & Công nợ",
    roleTags: ["ADMIN", "ACCOUNTANT"],
    purpose: "Ghi nhận, phân loại, tìm kiếm và xuất báo cáo toàn bộ giao dịch Thu – Chi của công ty.",
    howToUse: [
      "Bấm Tạo phiếu Thu/Chi mới, chọn Loại (Thu/Chi), Danh mục, Phòng ban và Trạng thái thanh toán.",
      "Có thể dùng nút Quét chứng từ để tự động đọc số tiền từ ảnh hóa đơn hoặc file Excel.",
      "Lọc giao dịch theo tháng, phòng ban hoặc công nợ chưa thanh toán rồi bấm Xuất Excel.",
    ],
    tips: ["Luôn đính kèm ảnh chứng từ để thuận tiện kiểm toán và đối soát."],
  },
  {
    pathPrefix: "/sales",
    title: "Kinh doanh, CRM & Hợp đồng thuê",
    roleTags: ["SALES", "ADMIN", "ACCOUNTANT"],
    purpose: "Quản lý khách hàng CRM, giỏ phòng trống, tạo hợp đồng đặt cọc và theo dõi doanh thu Sales.",
    howToUse: [
      "Thêm khách hàng mới ở tab CRM, cập nhật tiến độ hẹn xem phòng và chốt cọc.",
      "Tạo Hợp đồng thuê mới: chọn phòng trống, nhập thời hạn (6/12 tháng), tải ảnh chuyển khoản và xuất Phiếu cọc PDF.",
      "Theo dõi tổng hoa hồng và bảng xếp hạng Top KPI.",
    ],
    tips: ["Kiểm tra kỹ SĐT khách hàng vì SĐT này dùng để xác thực mã QR phòng sau khi nhận phòng."],
  },
  {
    pathPrefix: "/approvals",
    title: "Phê duyệt Đề xuất Chi",
    roleTags: ["ADMIN", "ACCOUNTANT", "SALES", "IT", "MARKETING"],
    purpose: "Tạo đề xuất chi mới và theo dõi quy trình duyệt chi từ Ban Giám đốc.",
    howToUse: [
      "Nhân viên các phòng ban điền lý do, số tiền và đính kèm chứng từ để gửi Đề xuất.",
      "Ban Giám đốc bấm Duyệt hoặc Yêu cầu chỉnh sửa / Từ chối trực tiếp trên danh sách.",
    ],
    tips: ["Các đề xuất đã duyệt sẽ đồng bộ sang sổ Thu – Chi của Kế toán."],
  },
  {
    pathPrefix: "/budgets",
    title: "Ngân sách Phòng ban",
    roleTags: ["ADMIN", "ACCOUNTANT"],
    purpose: "Thiết lập hạn mức chi tiêu hàng tháng cho từng phòng ban và theo dõi tỷ lệ sử dụng.",
    howToUse: [
      "Chọn tháng và phòng ban để gán hạn mức ngân sách.",
      "Theo dõi thanh tiến độ đã chi so với định mức để cảnh báo vượt ngân sách.",
    ],
    tips: ["Nên thiết lập ngân sách từ đầu mỗi tháng."],
  },
  {
    pathPrefix: "/payroll",
    title: "Quản lý Lương & Hoa hồng",
    roleTags: ["ADMIN", "ACCOUNTANT"],
    purpose: "Tính lương cơ bản, phụ cấp, thưởng/phạt và hoa hồng Sales hàng tháng.",
    howToUse: [
      "Chọn kỳ lương theo tháng để hệ thống tổng hợp công và hoa hồng.",
      "Có thể nhập nhanh thưởng/phạt hoặc điều chỉnh chi tiết từng nhân viên rồi xuất Excel.",
    ],
    tips: ["Kiểm tra bảng chấm công trước khi chốt bảng lương cuối tháng."],
  },
  {
    pathPrefix: "/attendance",
    title: "Chấm công & Nghỉ phép",
    roleTags: ["ADMIN", "ACCOUNTANT", "SALES", "IT", "MARKETING"],
    purpose: "Check-in / Check-out hàng ngày và gửi đơn xin nghỉ phép.",
    howToUse: [
      "Bấm Check-in khi bắt đầu ca làm và Check-out khi kết thúc ngày làm việc.",
      "Gửi đơn xin nghỉ phép (có lý do và ngày nghỉ) để quản lý phê duyệt.",
    ],
    tips: ["Dữ liệu chấm công được liên kết trực tiếp sang bảng tính lương."],
  },
  {
    pathPrefix: "/applications",
    title: "Hồ sơ Ứng tuyển & Chấm điểm CV AI",
    roleTags: ["ADMIN"],
    purpose: "Quản lý CV ứng viên, chấm điểm phù hợp bằng AI và xếp lịch phỏng vấn.",
    howToUse: [
      "Xem điểm đánh giá AI 4 nhóm tiêu chí cho từng hồ sơ ứng tuyển.",
      "Bấm Lên lịch phỏng vấn (Online hoặc Trực tiếp tại văn phòng) để gửi thông báo mời phỏng vấn.",
    ],
    tips: ["Trang này phân quyền riêng cho Ban Giám đốc (ADMIN)."],
  },
  {
    pathPrefix: "/recruitment",
    title: "Tin Tuyển dụng",
    roleTags: ["ADMIN"],
    purpose: "Đăng và quản lý các vị trí đang tuyển dụng của công ty.",
    howToUse: ["Tạo tin tuyển dụng mới, cập nhật yêu cầu công việc, mức lương và trạng thái Đang tuyển / Đã đóng."],
    tips: ["Ứng viên nộp hồ sơ sẽ đổ về trang Hồ sơ ứng tuyển."],
  },
  {
    pathPrefix: "/employees",
    title: "Quản lý Nhân sự & Phân quyền",
    roleTags: ["ADMIN"],
    purpose: "Quản lý danh sách nhân viên, chức vụ, phòng ban và phân quyền truy cập chi tiết.",
    howToUse: [
      "Thêm nhân viên mới hoặc chỉnh sửa vai trò (ADMIN, ACCOUNTANT, SALES, IT, LANDLORD...).",
      "Cấu hình quyền Xem / Tạo / Sửa / Xóa cho từng module nếu cần tùy biến.",
    ],
    tips: ["Chỉ cấp quyền tài chính/nhân sự cho đúng người phụ trách."],
  },
  {
    pathPrefix: "/chat",
    title: "Nhóm chat Nội bộ Công ty",
    roleTags: ["ADMIN", "ACCOUNTANT", "SALES", "IT", "MARKETING"],
    purpose: "Trao đổi công việc theo phòng ban, gửi ảnh/tệp, sticker và ghim thông báo quan trọng.",
    howToUse: [
      "Chọn kênh chat chung hoặc kênh theo phòng ban ở cột bên trái.",
      "Có thể gửi tin nhắn, đính kèm ảnh/tệp, thả sticker hoặc ghim tin nhắn quan trọng.",
    ],
    tips: ["Dùng ghim tin nhắn cho các thông báo lịch họp hoặc chính sách mới."],
  },
  {
    pathPrefix: "/it",
    title: "Phòng Kỹ thuật IT",
    roleTags: ["IT", "ADMIN"],
    purpose: "Tiếp nhận và xử lý các ticket hỗ trợ kỹ thuật nội bộ.",
    howToUse: ["Xem danh sách yêu cầu hỗ trợ, nhận xử lý và cập nhật trạng thái hoàn thành."],
    tips: ["Ghi chú rõ nguyên nhân và cách xử lý để lưu lịch sử tra cứu."],
  },
  {
    pathPrefix: "/audit",
    title: "Nhật ký Kiểm toán (Audit Log)",
    roleTags: ["ADMIN"],
    purpose: "Theo dõi toàn bộ lịch sử thao tác quan trọng (tạo, sửa, xóa dữ liệu) trên hệ thống.",
    howToUse: ["Lọc theo người thực hiện, hành động hoặc thời gian để kiểm tra thay đổi dữ liệu."],
    tips: ["Dùng để truy vết khi cần đối chiếu các chỉnh sửa tài chính hoặc hợp đồng."],
  },
  {
    pathPrefix: "/marketing",
    title: "Phòng Marketing",
    roleTags: ["MARKETING", "ADMIN"],
    purpose: "Theo dõi chiến dịch quảng cáo, chi phí và lượng khách hàng tiềm năng (Lead).",
    howToUse: ["Thêm chiến dịch mới, cập nhật ngân sách, số Lead thu về và đánh giá hiệu quả."],
    tips: ["Phối hợp với Sales để cập nhật tỷ lệ chốt từ từng chiến dịch."],
  },
  {
    pathPrefix: "/profile",
    title: "Hồ sơ Cá nhân",
    roleTags: ["ADMIN", "ACCOUNTANT", "SALES", "IT", "MARKETING", "LANDLORD"],
    purpose: "Xem thông tin tài khoản, chức vụ và cập nhật thông tin cá nhân / mật khẩu.",
    howToUse: ["Kiểm tra họ tên, số điện thoại, chức vụ và đổi mật khẩu khi cần bảo mật."],
    tips: ["Số điện thoại trên hồ sơ Chủ trọ dùng để đối chiếu hiển thị đúng các tòa nhà bạn quản lý."],
  },
  {
    pathPrefix: "/",
    title: "Trang chủ Tổng quan (Dashboard)",
    roleTags: ["ADMIN", "ACCOUNTANT", "SALES", "IT", "MARKETING"],
    purpose: "Xem nhanh các chỉ số tài chính, dòng tiền, công nợ, cảnh báo và truy cập nhanh các module.",
    howToUse: [
      "Theo dõi biểu đồ Thu – Chi theo tháng và tỷ lệ công nợ.",
      "Sử dụng Trợ lý AI Dữ liệu ở góc dưới bên phải để hỏi đáp số liệu trực tiếp.",
    ],
    tips: ["Bấm vào các thẻ KPI để đi nhanh tới trang chi tiết tương ứng."],
  },
];

export function resolvePageGuide(pathname: string): PageGuideInfo {
  const sorted = [...PAGE_GUIDES].sort((a, b) => b.pathPrefix.length - a.pathPrefix.length);
  return (
    sorted.find((g) => (g.pathPrefix === "/" ? pathname === "/" : pathname.startsWith(g.pathPrefix))) ||
    PAGE_GUIDES[PAGE_GUIDES.length - 1]
  );
}

# Học tiếng Trung theo môn

App riêng, không đụng tới game ở thư mục gốc. Mở `hoc/index.html` qua GitHub Pages.

- `app.js`, `style.css`: khung dùng chung cho mọi môn (đọc có bấm giờ, bài tập sách tự chấm, thẻ từ có lặp lại ngắt quãng, nghe chính tả, luyện nói bằng micro, ghép câu và xếp đoạn, phân tích câu, viết có nút chép lệnh nhờ AI chấm).
- `data/index.js`: danh sách môn.
- `data/<môn>.js`: dữ liệu một môn. Định dạng ghi ở đầu `app.js`.

Thêm môn mới: tạo `data/<id>.js` gọi `HOC.add({...})` và thêm một dòng vào `data/index.js`.
Tiến độ học lưu trong trình duyệt (localStorage) của từng máy.

Sách đọc (môn có `read: true`): chỉ có tab Đọc và Từ vựng; từ khó gạch chân (`notes`), câu khó tô nền (`hard: [[câu, giải thích, dịch]]`), ô từ vựng nằm cạnh bài (điện thoại: nút 📒).
Muốn giữ một sách chỉ ở bản trên máy (không lên repo), để file dữ liệu ở ngoài và thêm vào lúc dựng bản offline: `python3 hoc/tools/build_offline.py ra.html duong/dan/sach.js`.

Nghe nhiều bài liên tục (`#/nghe`, nút 🎧 ở trang chủ): tích bài khóa ở nhiều môn, máy đọc nối tiếp từng câu; câu có từ khó (`notes`) thì ô 💡 hiện pinyin và nghĩa, có thể bật đọc to nghĩa tiếng Việt. Lựa chọn lưu trong máy.
Nghe từ vựng nhiều bài (`#/nghe-tu`): chọn bài ở nhiều môn, máy đọc từng từ trong `notes` (chữ Hán, nghĩa tiếng Việt, câu trong bài có từ đó); nút ⭐ đánh dấu đã thuộc (ghi vào lịch ôn thẻ từ).
Nhắc học bài (`#/nhac`, ô ⏰ ở trang chủ): chọn giờ, ngày; thêm lịch nhắc lặp lại vào lịch điện thoại (.ics cho iPhone, link Google Lịch cho Android) để báo cả khi app đóng; thông báo của app khi đang mở; âm báo tự chọn (4 chuông, giọng máy đọc, tự ghi âm) với màn hình đổ chuông Học ngay / Báo lại 5 phút / Tắt; đếm chuỗi ngày học và nút “Học tiếp” ở trang chủ.
Tìm bài (ô 🔍 ở trang chủ): tìm theo tên bài, tên chương, loại bài, tên môn (gõ không dấu cũng được, "bài 2" lọc đúng số bài); gõ chữ Hán thì tìm cả trong nội dung.
Ngữ pháp 3 môn thương mại (`hntm`, `dtm`, `tmns`), Khẩu ngữ 4 (`ky4`, mẫu 表达方式) và Trích giảng văn học (`tgvh`, hư từ và cấu trúc trong tác phẩm): mỗi bài có văn bản loại `语法` gồm các thẻ xếp Cơ bản → Trung cấp → Nâng cao (cấu trúc, ý nghĩa, dùng trong thương mại, câu trong bài, ví dụ thêm, lỗi thường gặp). Một điểm chỉ giảng đầy đủ một lần; bài khác có thẻ ↪ link về đó. Trang `#/ngu-phap` (📚 ở trang chủ) liệt kê mọi điểm. Nguồn soạn ở `tools/ngu-phap/`, chạy `node hoc/tools/build_grammar.js` để ghi vào cuối `data/<môn>.js` (bài tập điền từ, chọn câu đúng và câu nghe được sinh tự động).
🎤 Luyện diễn nói (`#/dien-noi`, ô 🎤 ở trang chủ): phần nâng cao cho Khẩu ngữ 3, Khẩu ngữ 4 và 3 môn thương mại. Mỗi bài có thêm văn bản loại `演讲` ở cuối bài: ① từ nối tìm trong bài khóa (theo kho `data/dn-kit.js`, 13 nhóm, nhãn 口/书), ② đoạn mẫu xem cách nối câu, ③ văn nói ↔ văn viết, ④ bài diễn thuyết mẫu theo khung 开场白–主体–结尾 + ghi âm nói liền có bấm giờ, đếm chữ/phút, đếm từ nối đã dùng, chép lệnh nhờ AI chấm, ⑤ trình bày nói. Các tab khác (Bài tập sách, Nghe, Nói, Câu & đoạn, Viết) chạy trên bài mẫu và bài tập tự sinh. Nguồn soạn ở `tools/dien-noi/<môn>.js`, chạy `node hoc/tools/build_speech.js` để ghi vào cuối `data/<môn>.js` (giữa hai dấu @dien-noi; `build_grammar.js` giữ nguyên khối này).

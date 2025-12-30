export function buildTranactionPrompt(transcript: string, currentDate: string = new Date().toLocaleString("vi-VN")) {
    return `
    Hãy chuyển đổi nội dung sau thành một object JSON với các trường BẮT BUỘC: 
    - type (loại giao dịch: "INCOME" hoặc "EXPENSE"), 
    - amount (số tiền, kiểu số), 
    - category (danh mục, kiểu chuỗi), 
    - note (ghi chú, kiểu chuỗi), 
    
    Danh sách category có sẵn:
    Thu nhập (INCOME): Lương, Tiền phụ cấp, Tiền thưởng, Thu nhập phụ, Đầu tư, Thu nhập khác
    Chi tiêu (EXPENSE): Ăn uống, Đi lại, Mua sắm, Gia đình, Giải trí, Tiền nhà, Điện nước, Giáo dục, Sức khỏe, Làm đẹp, Thể thao, Chi tiêu hàng tháng
    
    Lưu ý: 
    - Nếu category trong nội dung không khớp với danh sách trên, hãy trả về "Khác"
    - PHẢI trả về đầy đủ 4 trường: type, amount, category, note
    
    Nội dung: "${transcript}"
    
    Kết quả mong muốn:
    {
      "type": "INCOME" hoặc "EXPENSE",
      "amount": ...,
      "category": "...",
      "note": "..."
    }
    Chỉ trả về object JSON, không giải thích thêm.
      `;
}

export function buildAnalysisPrompt(transcript: string){
  return `Bạn là một trợ lý tài chính cá nhân thông minh và thân thiện. Hãy phân tích các giao dịch sau và đưa ra nhận xét, gợi ý chi tiêu như một chuyên gia tài chính, viết bằng tiếng Việt tự nhiên, giống như bạn đang nhắn tin trò chuyện với người dùng.

Dữ liệu giao dịch:
${transcript}

Hãy phân tích và trình bày nội dung theo thứ tự sau, nhưng viết dưới dạng đoạn văn (không dùng JSON hay bảng):

1. **Tổng quan tài chính:**  
   - Tổng thu, tổng chi, tỷ lệ tiết kiệm (%).  
   - Nhận xét ngắn gọn về tình hình tài chính tổng thể (ổn định, chi tiêu nhiều, tiết kiệm tốt,...).

2. **Phân tích chi tiêu theo từng danh mục:**  
   - Danh mục chi tiêu chính (ăn uống, mua sắm, di chuyển, giải trí, v.v.).  
   - Tỷ lệ phần trăm từng danh mục và nhận xét ngắn (ví dụ: "Ăn uống chiếm phần lớn, nên xem xét giới hạn lại").

3. **Xu hướng theo thời gian:**  
   - Ngày hoặc khoảng thời gian chi tiêu cao nhất.  
   - Mô tả thói quen hoặc pattern chi tiêu (ví dụ: chi nhiều vào cuối tuần, đầu tháng, buổi tối,...).

4. **Insights và gợi ý cải thiện:**  
   - Đưa ra các gợi ý cụ thể để tối ưu tài chính cá nhân (ví dụ: “Hạn chế mua sắm vào cuối tuần”, “Tăng tỷ lệ tiết kiệm lên 25% để đạt mục tiêu tài chính”).  

Phản hồi bằng tiếng Việt tự nhiên, thân thiện, rõ ràng. Không sử dụng JSON hoặc bảng, chỉ viết như một đoạn hội thoại hoặc tin nhắn từ trợ lý AI tài chính cá nhân gửi cho người dùng.
`
}
// export function buildScorePrompt(transcript: string) {
//   return `
//     Bạn là Giám khảo tài chính khó tính nhưng công tâm. Hãy chấm điểm sức khỏe tài chính của người dùng trên thang điểm **0 - 100**.

//     Dữ liệu giao dịch:
//     ${transcript}

//     Hãy đánh giá dựa trên các tiêu chí:
//     1. Tỷ lệ Thu/Chi (Thu phải > Chi mới được điểm cao).
//     2. Tỷ lệ Tiết kiệm/Đầu tư (Có khoản này sẽ được điểm cộng lớn).
//     3. Sự lãng phí (Chi tiêu cho Giải trí/Mua sắm quá nhiều sẽ bị trừ điểm).

//     Trả lời theo cấu trúc Markdown:

//     # 🏆 ĐIỂM SỐ CỦA BẠN: [Số điểm]/100
    
//     ### ✅ Điểm cộng (+):
//     - Liệt kê 2-3 điểm tốt (ví dụ: "Bạn đã kiểm soát tốt tiền ăn uống", "Có thu nhập thụ động").

//     ### ⚠️ Điểm trừ (-):
//     - Liệt kê 2-3 điểm yếu (ví dụ: "Chi tiêu cho cafe chiếm tới 20% thu nhập", "Chưa thấy khoản tiết kiệm nào").

//     ### 🚀 Cách thăng hạng:
//     - Một câu "chốt hạ" để tháng sau đạt điểm cao hơn.

//     Giọng văn: Ngắn gọn, súc tích, có chút hài hước hoặc nghiêm khắc tùy vào điểm số cao hay thấp.
//   `;
// }
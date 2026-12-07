using System.Security.Claims;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using FoodReview.Api.DTOs;
using FoodReview.Api.Models;
using FoodReview.Api.Services;

namespace FoodReview.Api.Controllers;

[Authorize(Roles = "Admin")]
[ApiController]
[Route("api/[controller]")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AdminController : ControllerBase
{
    private readonly IAdminService _adminService;

    public AdminController(IAdminService adminService)
    {
        _adminService = adminService;
    }

    /// <summary>
    /// [Admin] Xem danh sách các báo cáo vi phạm bài review từ sinh viên
    /// </summary>
    [HttpGet("reports")]
    public async Task<ActionResult<ApiResponse<List<ReportDto>>>> GetReports([FromQuery] ReportStatus? status = null)
    {
        var reports = await _adminService.GetReportsAsync(status);
        return Ok(new ApiResponse<List<ReportDto>>(true, "Lấy danh sách báo cáo thành công.", reports));
    }

    /// <summary>
    /// [Admin] Xử lý báo cáo vi phạm (Duyệt/Bỏ qua, tùy chọn ẩn bài review bị báo cáo)
    /// </summary>
    [HttpPut("reports/{id:int}/resolve")]
    public async Task<ActionResult<ApiResponse<bool>>> ResolveReport(int id, [FromBody] ResolveReportRequest request)
    {
        var adminIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(adminIdStr, out var adminId))
        {
            return Unauthorized(new ApiResponse<bool>(false, "Phiên làm việc admin không hợp lệ."));
        }

        if (request.Status is not (ReportStatus.Resolved or ReportStatus.Dismissed)
            || (request.HideReview && request.Status != ReportStatus.Resolved))
            return BadRequest(new ApiResponse<bool>(false, "Trạng thái xử lý không hợp lệ."));

        var success = await _adminService.ResolveReportAsync(id, adminId, request);
        if (!success)
        {
            return NotFound(new ApiResponse<bool>(false, "Không tìm thấy báo cáo đang chờ xử lý."));
        }

        return Ok(new ApiResponse<bool>(true, "Đã xử lý báo cáo thành công.", true));
    }

    /// <summary>
    /// [Admin] Xem danh sách tất cả người dùng trong hệ thống
    /// </summary>
    [HttpGet("users")]
    public async Task<ActionResult<ApiResponse<List<AdminUserDto>>>> GetUsers()
    {
        var users = await _adminService.GetAllUsersAsync();
        return Ok(new ApiResponse<List<AdminUserDto>>(true, "Lấy danh sách người dùng thành công.", users));
    }

    [HttpPut("users/{id:int}/status")]
    public async Task<ActionResult<ApiResponse<bool>>> SetUserStatus(int id, SetStatusRequest request)
    {
        if (request.Status > 1)
            return BadRequest(new ApiResponse<bool>(false, "Trạng thái tài khoản không hợp lệ."));
        var success = await _adminService.SetUserStatusAsync(id, request.Status);
        return !success
            ? NotFound(new ApiResponse<bool>(false, "Không tìm thấy tài khoản người dùng để cập nhật."))
            : Ok(new ApiResponse<bool>(true, "Đã cập nhật tài khoản.", true));
    }

    [HttpGet("reports/automatic")]
    public async Task<ActionResult<ApiResponse<List<AdminAutomaticReportDto>>>> GetAutomaticReports()
    {
        var reports = await _adminService.GetAutomaticReportsAsync();
        return Ok(new ApiResponse<List<AdminAutomaticReportDto>>(true, "Đã tải báo cáo đánh giá tự động.", reports));
    }

    [HttpPut("reports/automatic/{id:int}/resolve")]
    public async Task<ActionResult<ApiResponse<bool>>> ResolveAutomaticReport(int id, SetStatusRequest request)
    {
        if (request.Status is not (1 or 2))
            return BadRequest(new ApiResponse<bool>(false, "Trạng thái xử lý không hợp lệ."));
        var success = await _adminService.ResolveAutomaticReportAsync(id, request.Status);
        return !success
            ? NotFound(new ApiResponse<bool>(false, "Không tìm thấy báo cáo tự động đang chờ xử lý."))
            : Ok(new ApiResponse<bool>(true, "Đã cập nhật báo cáo.", true));
    }

    [HttpGet("reviews")]
    public async Task<ActionResult<ApiResponse<PagedResult<AdminReviewDto>>>> GetReviews(
        [FromQuery, Range(1, 1000000)] int page = 1)
    {
        var result = await _adminService.GetReviewsAsync(page);
        return Ok(new ApiResponse<PagedResult<AdminReviewDto>>(true, "Đã tải đánh giá.", result));
    }

    [HttpPut("places/{id:int}/status")]
    public async Task<ActionResult<ApiResponse<bool>>> SetPlaceStatus(int id, SetStatusRequest request)
    {
        var success = await _adminService.SetPlaceStatusAsync(id, request.Status);
        return !success
            ? NotFound(new ApiResponse<bool>(false, "Không tìm thấy quán."))
            : Ok(new ApiResponse<bool>(true, "Đã cập nhật trạng thái quán.", true));
    }

    /// <summary>
    /// [Admin] Quản lý toàn bộ quán ăn (bao gồm cả quán Nháp, Đã đăng, và Đã ẩn)
    /// </summary>
    [HttpGet("places")]
    public async Task<ActionResult<ApiResponse<List<PlaceSummaryDto>>>> GetAllPlaces()
    {
        var places = await _adminService.GetAllPlacesForAdminAsync();
        return Ok(new ApiResponse<List<PlaceSummaryDto>>(true, "Lấy danh sách quản lý địa điểm thành công.", places));
    }

    /// <summary>
    /// [Admin] Cập nhật trạng thái hiển thị của bài review (Pending, Published, Hidden)
    /// </summary>
    [HttpPut("reviews/{id:int}/visibility")]
    public async Task<ActionResult<ApiResponse<bool>>> ToggleReviewVisibility(int id, [FromBody] ReviewStatus newStatus)
    {
        if (!Enum.IsDefined(newStatus))
            return BadRequest(new ApiResponse<bool>(false, "Trạng thái đánh giá không hợp lệ."));
        var success = await _adminService.ToggleReviewVisibilityAsync(id, newStatus);
        if (!success)
        {
            return NotFound(new ApiResponse<bool>(false, "Không tìm thấy đánh giá."));
        }

        return Ok(new ApiResponse<bool>(true, "Đã cập nhật trạng thái hiển thị của đánh giá.", true));
    }
}


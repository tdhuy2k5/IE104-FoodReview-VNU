using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using FoodReview.Api.DTOs;
using FoodReview.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoodReview.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/my-reports")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class MyReportsController(ReportService reports) : ControllerBase
{
    private int? CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<MyReportDto>>>> Get(
        [FromQuery, Range(1, 1000000)] int page = 1)
    {
        if (CurrentUserId is not int userId)
            return Unauthorized();

        var result = await reports.GetHistoryAsync(userId, page);
        return Ok(new ApiResponse<PagedResult<MyReportDto>>(true, "Đã tải báo cáo của bạn.", result));
    }

}
